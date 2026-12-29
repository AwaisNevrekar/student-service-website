import type { ErrorCode, FieldErrors } from "@/lib/http/errors";
import { tellOtherTabs } from "./session";

/** Browser only. The one way a screen talks to /api. It never throws: check `ok`. Words: docs/ux/COPY.md section 3. */

export interface ApiFailure {
  /** `offline`: no answer came. `aborted`: you cancelled it with `signal`, so show nothing. */
  code: ErrorCode | "offline" | "aborted";
  /** Ready to show as it is. */
  message: string;
  /** Field path ("title", "impact.2") to its message. Empty when there are none. */
  fields: FieldErrors;
  /** Only for `rate_limited`: how long to wait, in words, such as "12 seconds". */
  wait?: string;
}
export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiFailure };

export interface ApiOptions {
  signal?: AbortSignal;
  /** Set it for a form with typed text: a signed-out student then gets a message instead of losing it to /login. */
  stay?: boolean;
}

type Method = "GET" | "POST" | "PATCH" | "DELETE";

const TEXT = {
  offline: "You are offline. What you typed is still here. Try again when you are connected.",
  signedOut: "You are signed out. Sign in, then come back and save.",
  notFound: "We could not find this. It may have been deleted.",
  internal: "Something went wrong on our side. Please try again.",
};

/** One token per page load. It belongs to the session, so whatever changes the session forgets it. */
let csrf: Promise<string | null> | null = null;

/** Call it when a form appears, so the first press has no extra wait. */
export function warmUp(): void {
  csrf ??= fetch("/api/auth/csrf", { cache: "no-store" })
    .then(async (response) => (response.ok ? ((await response.json()) as { data: { token: string } }).data.token : null))
    .catch(() => null);
}

async function csrfToken(): Promise<string> {
  warmUp();
  const token = await csrf;
  if (!token) csrf = null;
  return token ?? "";
}

const changesSession = (method: Method, path: string): boolean =>
  path.startsWith("/api/auth/") || path === "/api/account/password" || (method === "DELETE" && path === "/api/account");

/** After these, someone else may be signed in, or nobody. */
const changesStudent = (method: Method, path: string): boolean =>
  ["/api/auth/login", "/api/auth/logout", "/api/auth/verify-email", "/api/auth/reset-password"].includes(path) ||
  (method === "DELETE" && path === "/api/account");

/** Whose page this is, or null before sign-in. */
let owner: string | null = null;

/**
 * Every request says for whom the page was made, and the server refuses it when another student is signed in by now.
 * Without that, a tab left open on a shared computer would save into the account of whoever came next.
 */
export function actFor(username: string): () => void {
  owner = username;
  return () => {
    owner = null;
  };
}

/** `const saved = await api<{ course: Course }>("POST", "/api/courses", { name }); if (!saved.ok) ...` */
export async function api<T>(method: Method, path: string, body?: object, options: ApiOptions = {}): Promise<ApiResult<T>> {
  const answer = await send(method, path, body, options);
  if (!(answer instanceof Response)) return { ok: false, error: answer };
  try {
    return { ok: true, data: ((await answer.json()) as { data: T }).data };
  } catch {
    return { ok: false, error: failure(options.signal?.aborted ? "aborted" : "internal", TEXT.internal) };
  }
}

/** Saves the answer as a file, under the name the server gave it. */
export async function download(method: "GET" | "POST", path: string, body?: object): Promise<ApiResult<null>> {
  const answer = await send(method, path, body, {});
  if (!(answer instanceof Response)) return { ok: false, error: answer };
  const name = /filename="([^"]+)"/.exec(answer.headers.get("Content-Disposition") ?? "")?.[1] ?? "download";
  const link = document.createElement("a");
  link.href = URL.createObjectURL(await answer.blob());
  link.download = name;
  link.click();
  // The browser reads the file after the click returns.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  return { ok: true, data: null };
}

async function send(method: Method, path: string, body: object | undefined, options: ApiOptions): Promise<Response | ApiFailure> {
  const attempt = async (): Promise<Response> => {
    const headers: Record<string, string> = {};
    if (owner) headers["x-account"] = owner;
    if (method !== "GET") headers["x-csrf-token"] = await csrfToken();
    if (body) headers["Content-Type"] = "application/json";
    return fetch(path, { method, headers, body: body && JSON.stringify(body), signal: options.signal ?? null, cache: "no-store" });
  };
  try {
    let response = await attempt();
    let error = response.ok ? null : await readError(response);
    if (error?.code === "csrf_invalid") {
      // The session changed in another tab, or the page is old. One quiet retry with a new token. The server still
      // refuses it when the session is not this student's.
      csrf = null;
      response = await attempt();
      error = response.ok ? null : await readError(response);
    }
    if (changesSession(method, path)) csrf = null;
    if (!error && changesStudent(method, path)) tellOtherTabs();
    if (!error) return response;
    // A full page load on purpose: nothing of the old session may stay in memory.
    /* eslint-disable @next/next/no-location-assign-relative-destination */
    if (error.code === "email_unverified") location.assign("/check-email");
    if (error.code === "unauthenticated" && !options.stay) location.assign("/login");
    /* eslint-enable @next/next/no-location-assign-relative-destination */
    return error;
  } catch {
    return options.signal?.aborted ? failure("aborted", "") : failure("offline", TEXT.offline);
  }
}

const failure = (code: ApiFailure["code"], message: string, fields: FieldErrors = {}): ApiFailure => ({ code, message, fields });

async function readError(response: Response): Promise<ApiFailure> {
  const body = (await response.json().catch(() => null)) as { error?: Partial<ApiFailure> } | null;
  const code = body?.error?.code ?? "internal";
  const fields = body?.error?.fields;
  if (code === "unauthenticated") return failure(code, TEXT.signedOut);
  if (code === "not_found") return failure(code, TEXT.notFound, fields);
  if (code === "rate_limited") {
    const wait = waitText(Number(response.headers.get("Retry-After")));
    return { ...failure(code, `Too many tries. Please wait ${wait} and try again.`), wait };
  }
  return failure(code, body?.error?.message ?? TEXT.internal, fields);
}

/** "40 seconds", "12 minutes", "1 hour". Rounded up, so nobody comes back too early. */
export function waitText(seconds: number): string {
  if (!(seconds > 0)) return "a little";
  if (seconds < 60) return seconds === 1 ? "1 second" : `${Math.ceil(seconds)} seconds`;
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 60) return minutes === 1 ? "1 minute" : `${minutes} minutes`;
  const hours = Math.ceil(minutes / 60);
  return hours === 1 ? "1 hour" : `${hours} hours`;
}
