import { randomBytes, randomInt } from "node:crypto";
import { existsSync } from "node:fs";
import { inArray } from "drizzle-orm";
import { users } from "@/db/schema";
import { createSession } from "@/lib/auth/session";
import { hashPassword } from "@/lib/auth/password";
import { closeDb, db } from "@/lib/db";

/**
 * Talks to the running app over real HTTP, and sets up data straight in its database.
 * Default: the production build on port 3100. TEST_TARGET=dev: the shared dev server on port 3000.
 */
const dev = process.env.TEST_TARGET === "dev";
if (dev && existsSync(".env.local")) process.loadEnvFile(".env.local");

/** TEST_SERVER: a second dev server on the same data, started with that address as its APP_ORIGIN. */
export const BASE = process.env.TEST_SERVER ?? (dev ? "http://localhost:3000" : "http://localhost:3100");
const MAIL = dev ? "http://127.0.0.1:8025" : "http://127.0.0.1:8035";
export const PASSWORD = "correct horse battery staple 9";

const created: string[] = [];
const tag = () => randomBytes(5).toString("hex");
/** Limits count by address, so every client gets its own. */
export const randomIp = () => `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;

export interface Answer<T = unknown> {
  status: number;
  headers: Headers;
  data: T;
  error?: { code: string; message: string; fields?: Record<string, string> };
  text: string;
}

export interface CallOptions {
  headers?: Record<string, string>;
  /** Leave the CSRF token out, to prove that the request is refused. */
  csrf?: false;
}

/** One browser: keeps its cookies, address and CSRF token. */
export class Client {
  readonly cookies = new Map<string, string>();
  constructor(readonly ip = randomIp()) {}

  private async send(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const response = await fetch(BASE + path, {
      method,
      redirect: "manual",
      headers: {
        "x-forwarded-for": this.ip,
        cookie: [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; "),
        ...(method !== "GET" && { origin: BASE }),
        ...(body !== undefined && { "content-type": "application/json" }),
        ...headers,
      },
      ...(body !== undefined && { body: typeof body === "string" ? body : JSON.stringify(body) }),
    });
    for (const line of response.headers.getSetCookie()) {
      const [pair = ""] = line.split(";", 1);
      const name = pair.slice(0, pair.indexOf("="));
      const value = pair.slice(name.length + 1);
      if (value === "" || /max-age=0(;|$)/i.test(line)) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
    return response;
  }

  async call<T = unknown>(method: string, path: string, body?: unknown, options: CallOptions = {}): Promise<Answer<T>> {
    const headers = { ...options.headers };
    if (method !== "GET" && options.csrf !== false && !headers["x-csrf-token"]) {
      const token = (await (await this.send("GET", "/api/auth/csrf")).json()) as { data: { token: string } };
      headers["x-csrf-token"] = token.data.token;
    }
    const response = await this.send(method, path, body, headers);
    const text = await response.text();
    const json = response.headers.get("content-type")?.includes("application/json") ? JSON.parse(text) : {};
    return { status: response.status, headers: response.headers, data: json.data as T, error: json.error, text };
  }

  get = <T = unknown>(path: string, options?: CallOptions) => this.call<T>("GET", path, undefined, options);
  post = <T = unknown>(path: string, body: unknown = {}, options?: CallOptions) => this.call<T>("POST", path, body, options);
  patch = <T = unknown>(path: string, body: unknown, options?: CallOptions) => this.call<T>("PATCH", path, body, options);
  delete = <T = unknown>(path: string, body?: unknown, options?: CallOptions) => this.call<T>("DELETE", path, body, options);
}

export interface TestUser {
  id: string;
  username: string;
  email: string;
  client: Client;
}

let passwordHash: Promise<string> | undefined;

/** A signed-in student with PASSWORD. Verified and onboarded unless told otherwise. */
export async function createUser(options: { verified?: boolean; onboarded?: boolean; timezone?: string } = {}): Promise<TestUser> {
  const { verified = true, onboarded = true, timezone = "Asia/Dubai" } = options;
  const username = `t${tag()}`;
  const email = `${username}@example.com`;
  passwordHash ??= hashPassword(PASSWORD);
  const [user] = await db()
    .insert(users)
    .values({
      username,
      usernameKey: username,
      email,
      emailKey: email,
      passwordHash: await passwordHash,
      timezone,
      emailVerifiedAt: verified ? new Date() : null,
      onboardedAt: onboarded ? new Date() : null,
    })
    .returning({ id: users.id });
  if (!user) throw new Error("The test user was not created");
  created.push(user.id);
  const client = new Client();
  client.cookies.set("__Host-session", await createSession(user.id));
  return { id: user.id, username, email, client };
}

export interface Email {
  to: string | string[];
  subject: string;
  text: string;
  html: string;
}

/** Emails to one address, oldest first. Waits until `count` have arrived. */
export async function emailsTo(address: string, count = 1, timeoutMs = 8_000): Promise<Email[]> {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const all = (await (await fetch(`${MAIL}/inbox`)).json()) as Email[];
    const mine = all.filter((mail) => [mail.to].flat().includes(address)).toReversed();
    if (mine.length >= count || Date.now() > until) return mine;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

/** Call in afterAll: removes this file's users and everything they own, then closes the connection. */
export async function cleanUp(): Promise<void> {
  if (created.length > 0) await db().delete(users).where(inArray(users.id, created.splice(0)));
  await closeDb();
}
