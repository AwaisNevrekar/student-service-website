import "server-only";
import { env } from "@/lib/env";
import { readDeviceCookie } from "@/lib/http/cookies";
import { hmacSha256, randomToken, safeEqual } from "@/lib/http/crypto";

/**
 * Remembers that someone in this browser knew the password of an account. It opens nothing: it only gives
 * the browser its own sign-in limit for that account, so a stranger who keeps guessing cannot lock the
 * student out. The value is `id.hmac(username).hmac(email)`, and nothing about it is stored.
 */

/** Usernames never hold "@", so a name has one meaning. The id has a fixed length, so the text has one too. */
const sign = (id: string, name: string): string => hmacSha256(env().CSRF_SECRET, `device ${id} ${name}`);

interface Owner {
  username: string;
  email: string;
  emailVerifiedAt: Date | null;
}

/**
 * A new value for deviceCookie(). Only after a right password or a finished reset. Null until the address is
 * confirmed: anyone can open an account with a student's address, and would collect devices for it before the
 * student takes it over with a reset.
 */
export function rememberDevice({ username, email, emailVerifiedAt }: Owner): string | null {
  if (!emailVerifiedAt) return null;
  const id = randomToken();
  return [id, sign(id, username.toLowerCase()), sign(id, email.toLowerCase())].join(".");
}

/**
 * The id of this browser when it is known for the account that is typed, trimmed and in lower case. Null for
 * another account, a changed value or no cookie. Looks at the request only, so it cannot tell who has an account.
 */
export function knownDevice(headers: Headers, identifier: string): string | null {
  const [id = "", byUsername = "", byEmail = ""] = readDeviceCookie(headers)?.split(".") ?? [];
  if (!id) return null;
  return safeEqual(sign(id, identifier), identifier.includes("@") ? byEmail : byUsername) ? id : null;
}
