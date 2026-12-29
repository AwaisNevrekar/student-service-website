import "server-only";
import { z } from "zod";
import { readSession, type SessionUser } from "@/lib/auth/session";
import { log } from "@/lib/log";
import { assertCsrf } from "./csrf";
import { ApiError, type FieldErrors } from "./errors";
import { clientIp } from "./ip";
import { enforceLimits, type LimitName } from "./rate-limit";

const MAX_BODY_BYTES = 64 * 1024;

/** `none`: anyone. `session`: signed in. `verified`: signed in with a verified email. */
export type RouteAuth = "none" | "session" | "verified";

type Output<S> = S extends z.ZodType ? z.output<S> : undefined;

export interface RouteOptions<A, P, Q, B> {
  auth: A;
  /** A limit from the contract, several of them, or "none": only for the cron route and the CSRF token. */
  limit: LimitName | readonly LimitName[] | "none";
  /** z.strictObject schemas. Anything sent without a schema here is refused. */
  params?: P;
  query?: Q;
  body?: B;
  /** The answer takes at least this long, for routes that must not reveal whether an account exists. */
  minMs?: number;
}

export type RouteContext<A, P, Q, B> = {
  request: Request;
  ip: string;
  /** Only wrong tries count: call this as soon as a `login`, `password_check` or `token_submit` turned out right. */
  giveTryBack: () => Promise<void>;
  params: Output<P>;
  query: Output<Q>;
  body: Output<B>;
} & (A extends "none" ? unknown : { userId: string; user: SessionUser; sessionTokenHash: string });

type NextHandler = (request: Request, context: { params: Promise<unknown> }) => Promise<Response>;

/**
 * Builds a route handler. In order: body size, session, rate limit, CSRF, confirmed email, Zod, handler. So
 * what is refused for a signed-in student counts too. Without a session CSRF comes before the rate limit, or
 * another website could use up a visitor's tries. The handler returns the object to send as `{ data }`, or a
 * Response from reply() or fileReply(). To fail, it throws an ApiError; anything else thrown is logged and
 * answered with a bare 500.
 */
export function route<
  A extends RouteAuth,
  P extends z.ZodType | undefined = undefined,
  Q extends z.ZodType | undefined = undefined,
  B extends z.ZodType | undefined = undefined,
>(
  options: RouteOptions<A, P, Q, B>,
  handler: (context: RouteContext<A, P, Q, B>) => Promise<object> | object,
): NextHandler {
  for (const schema of [options.params, options.query, options.body]) if (schema) assertStrict(schema);
  const { limit } = options;
  const limits: readonly LimitName[] = limit === "none" ? [] : typeof limit === "string" ? [limit] : limit;

  return async (request, { params }) => {
    const startedAt = performance.now();
    const who: Who = { ip: clientIp(request) };
    let response: Response;
    try {
      const changesState = !["GET", "HEAD", "OPTIONS"].includes(request.method);
      const rawBody = changesState ? await readBody(request) : "";

      const session = options.auth === "none" ? null : await readSession(request.headers);
      if (options.auth !== "none" && !session) throw new ApiError("unauthenticated");
      who.userId = session?.user.id;
      // The page says for whom it was made. Another student may have signed in since, in another tab.
      const madeFor = request.headers.get("x-account");
      if (session && madeFor !== null && madeFor !== session.user.username) throw new ApiError("unauthenticated");

      const json = parseJson(request, rawBody);
      const { headers } = request;
      const enforce = () => enforceLimits(limits, { ...who, headers, body: json.ok ? json.value : undefined });
      const counted = session ? await enforce() : null;
      if (changesState) assertCsrf(request);
      const giveTryBack = counted ?? (await enforce());
      if (options.auth === "verified" && !session?.user.emailVerifiedAt) throw new ApiError("email_unverified");
      if (!json.ok) throw new ApiError("invalid_input");

      const context = {
        request,
        ip: who.ip,
        giveTryBack,
        params: parseParams(options.params, await params),
        ...parseInput(options.query, options.body, request, json.value),
        ...(session && { userId: session.user.id, user: session.user, sessionTokenHash: session.tokenHash }),
      };
      // The checks above are what makes this shape true; TypeScript cannot follow them through `auth`.
      const result = await handler(context as unknown as RouteContext<A, P, Q, B>);
      response = result instanceof Response ? result : reply(result);
    } catch (error) {
      response = toFailure(error, request, who).toResponse();
    }
    if (options.minMs) {
      const wait = options.minMs - (performance.now() - startedAt);
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    }
    response.headers.set("Cache-Control", "no-store");
    return response;
  };
}

/** A success answer with another status, or with cookies from lib/http/cookies.ts. */
export function reply(data: object, init: { status?: 200 | 201 | 202; cookies?: string[] } = {}): Response {
  const headers = new Headers();
  for (const cookie of init.cookies ?? []) headers.append("Set-Cookie", cookie);
  return Response.json({ data }, { status: init.status ?? 200, headers });
}

/** A download. `filename` is reduced to safe characters. */
export function fileReply(
  content: string | Uint8Array<ArrayBuffer>,
  file: { filename: string; contentType: string },
): Response {
  const filename = file.filename.replace(/[^A-Za-z0-9._-]+/g, "-");
  return new Response(content, {
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}

/** The params schema for a route with one id: `params: idParam("courseId")`. A bad id is a 404. */
export const idParam = <Name extends string>(name: Name) =>
  z.strictObject({ [name]: z.uuid() } as Record<Name, z.ZodUUID>);

interface Who {
  ip: string;
  userId?: string;
}

/** Counts bytes while reading, because Content-Length can be missing or untrue. */
async function readBody(request: Request): Promise<string> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) throw new ApiError("too_large");
  if (!request.body) return "";
  const decoder = new TextDecoder();
  const reader = request.body.getReader();
  let text = "";
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new ApiError("too_large");
    }
    text += decoder.decode(value, { stream: true });
  }
}

function parseJson(request: Request, text: string): { ok: true; value: unknown } | { ok: false } {
  if (text === "") return { ok: true, value: undefined };
  const type = request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase();
  if (type !== "application/json") return { ok: false };
  try {
    return { ok: true, value: JSON.parse(text, refuseNul) };
  } catch {
    return { ok: false };
  }
}

/** Postgres text cannot hold NUL, so it would otherwise fail later as a 500. */
function refuseNul(_key: string, value: unknown): unknown {
  if (typeof value === "string" && value.includes("\0")) throw new SyntaxError("NUL in text");
  return value;
}

/** A malformed id names nothing, so it is a 404 like any other missing record. */
function parseParams(schema: z.ZodType | undefined, params: unknown): unknown {
  if (!schema) {
    if (params && Object.keys(params).length > 0) throw new Error("This route has params but no params schema");
    return undefined;
  }
  const result = schema.safeParse(params);
  if (!result.success) throw new ApiError("not_found");
  return result.data;
}

function parseInput(
  querySchema: z.ZodType | undefined,
  bodySchema: z.ZodType | undefined,
  request: Request,
  body: unknown,
): { query: unknown; body: unknown } {
  const search: Record<string, string | string[]> = {};
  for (const [name, value] of new URL(request.url).searchParams) {
    if (value.includes("\0")) throw new ApiError("invalid_input");
    // A repeated name becomes a list, which a plain string schema then refuses.
    const earlier = Object.hasOwn(search, name) ? search[name] : undefined;
    const next = earlier === undefined ? value : [earlier, value].flat();
    Object.defineProperty(search, name, { value: next, enumerable: true, configurable: true, writable: true });
  }
  const nothing = z.strictObject({});
  const query = (querySchema ?? nothing).safeParse(search);
  const parsed = (bodySchema ?? nothing).safeParse(body ?? {});
  if (query.success && parsed.success) {
    return {
      query: querySchema ? query.data : undefined,
      body: bodySchema ? parsed.data : undefined,
    };
  }
  throw new ApiError("invalid_input", { fields: { ...fieldErrors(query), ...fieldErrors(parsed) } });
}

function fieldErrors(result: z.ZodSafeParseResult<unknown>): FieldErrors {
  const fields: FieldErrors = {};
  for (const issue of result.error?.issues ?? []) {
    const names =
      issue.code === "unrecognized_keys"
        ? issue.keys.slice(0, 10).map((key) => [...issue.path, key.slice(0, 60)])
        : [issue.path];
    for (const path of names) fields[path.join(".") || "form"] ??= issue.message;
  }
  return fields;
}

/** Logs what the contract asks to be logged, and turns anything unknown into a 500 with no detail. */
function toFailure(error: unknown, request: Request, who: Who): ApiError {
  const where = { method: request.method, path: new URL(request.url).pathname, ...who };
  const known = error instanceof ApiError ? error : who.userId ? fromDatabase(error) : null;
  if (!known) {
    log.error("request_failed", where, error);
    return new ApiError("internal");
  }
  if (known.code === "invalid_credentials") log.warn("login_failed", where);
  else if (known.status === 403) log.warn("forbidden", { ...where, code: known.code });
  else if (known.status === 429) log.warn("rate_limited", { ...where, retryAfter: known.retryAfterSeconds });
  else if (known.status >= 500) log.error("unavailable", { ...where, code: known.code });
  return known;
}

/** Signed-in routes only: before sign-in, a 409 could reveal that an account exists. */
function fromDatabase(error: unknown): ApiError | null {
  const cause = error instanceof Error ? error.cause : undefined;
  const code = cause instanceof Error && "code" in cause ? cause.code : undefined;
  if (code === "23505") return new ApiError("conflict");
  // The composite foreign keys refuse a parent that is missing or belongs to someone else.
  if (code === "23503") return new ApiError("not_found");
  return null;
}

/** Stops the build when a schema would silently drop unknown fields instead of refusing them. */
function assertStrict(schema: z.core.$ZodType): void {
  const { def } = schema._zod;
  if (schema instanceof z.ZodObject) {
    if (schema.def.catchall?._zod.def.type !== "never") throw new Error("Use z.strictObject for route input");
    Object.values(schema.shape as Record<string, z.core.$ZodType>).forEach(assertStrict);
  } else if (schema instanceof z.ZodArray) assertStrict(schema.element);
  else if (schema instanceof z.ZodUnion) schema.options.forEach(assertStrict);
  else if (schema instanceof z.ZodPipe) assertStrict(schema.in);
  else if ("innerType" in def) assertStrict(def.innerType as z.core.$ZodType);
}
