import "server-only";
import { isToken } from "./crypto";

/**
 * Cookies are read from the request headers and written as Set-Cookie strings, so a handler behaves the
 * same under real HTTP and in a test. Pass the strings to reply({ cookies: [...] }).
 */

const SESSION = "__Host-session";
const PRE = "__Host-pre";
export const SESSION_MAX_DAYS = 30;

/** The first cookie with this name, if it has the shape of one of our tokens. */
function readToken(headers: Headers, name: string): string | null {
  for (const part of (headers.get("cookie") ?? "").split(";")) {
    const equals = part.indexOf("=");
    if (equals === -1 || part.slice(0, equals).trim() !== name) continue;
    const value = part.slice(equals + 1).trim();
    return isToken(value) ? value : null;
  }
  return null;
}

export const readSessionCookie = (headers: Headers): string | null => readToken(headers, SESSION);
export const readPreCookie = (headers: Headers): string | null => readToken(headers, PRE);

/** Lives as long as the absolute expiry. The idle expiry is enforced by the database. */
export const sessionCookie = (token: string): string =>
  `${SESSION}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_MAX_DAYS * 24 * 60 * 60}`;

export const clearSessionCookie = (): string =>
  `${SESSION}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

/** Holds the CSRF secret before sign-in. Gone when the browser closes. */
export const preCookie = (token: string): string => `${PRE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict`;
