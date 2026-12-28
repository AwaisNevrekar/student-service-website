import "server-only";
import { isToken } from "./crypto";

/**
 * Cookies are read from the request headers and written as Set-Cookie strings, so a handler behaves the
 * same under real HTTP and in a test. Pass the strings to reply({ cookies: [...] }).
 */

const SESSION = "__Host-session";
const PRE = "__Host-pre";
const DEVICE = "__Host-device";
export const SESSION_MAX_DAYS = 30;
const DEVICE_DAYS = 180;

/** The first cookie with this name, if it has the shape of a value we gave it. */
function read(headers: Headers, name: string, isOurs: (value: string) => boolean): string | null {
  for (const part of (headers.get("cookie") ?? "").split(";")) {
    const equals = part.indexOf("=");
    if (equals === -1 || part.slice(0, equals).trim() !== name) continue;
    const value = part.slice(equals + 1).trim();
    return isOurs(value) ? value : null;
  }
  return null;
}

export const readSessionCookie = (headers: Headers): string | null => read(headers, SESSION, isToken);
export const readPreCookie = (headers: Headers): string | null => read(headers, PRE, isToken);
/** An id and two HMACs. What they say is checked in lib/auth/device.ts. */
export const readDeviceCookie = (headers: Headers): string | null =>
  read(headers, DEVICE, (value) => /^[A-Za-z0-9_-]{43}(\.[0-9a-f]{64}){2}$/.test(value));

/** Lives as long as the absolute expiry. The idle expiry is enforced by the database. */
export const sessionCookie = (token: string): string =>
  `${SESSION}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_MAX_DAYS * 24 * 60 * 60}`;

export const clearSessionCookie = (): string =>
  `${SESSION}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

/** `value` comes from rememberDevice(); null gives no cookie. Logout keeps it; deleting the account clears it. */
export const deviceCookie = (value: string | null): string[] =>
  value ? [`${DEVICE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${DEVICE_DAYS * 24 * 60 * 60}`] : [];

export const clearDeviceCookie = (): string => `${DEVICE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

/** Holds the CSRF secret before sign-in. Gone when the browser closes. */
export const preCookie = (token: string): string => `${PRE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict`;
