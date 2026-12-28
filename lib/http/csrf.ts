import "server-only";
import { env } from "@/lib/env";
import { preCookie, readPreCookie, readSessionCookie } from "./cookies";
import { hmacSha256, randomToken, safeEqual, sha256 } from "./crypto";
import { ApiError } from "./errors";

/**
 * The token is HMAC(CSRF_SECRET, session token hash), or of the pre cookie before sign-in. Which one
 * depends only on the cookies sent, so issuing and checking always agree, even for an expired session.
 */
function binding(headers: Headers): string | null {
  const session = readSessionCookie(headers);
  return session ? sha256(session) : readPreCookie(headers);
}

/** For GET /api/auth/csrf. `cookie` is set when the browser has nothing to bind the token to yet. */
export function issueCsrfToken(request: Request): { token: string; cookie: string | null } {
  const existing = binding(request.headers);
  if (existing) return { token: hmacSha256(env().CSRF_SECRET, existing), cookie: null };
  const pre = randomToken();
  return { token: hmacSha256(env().CSRF_SECRET, pre), cookie: preCookie(pre) };
}

/** route() calls this for every state-changing request. Throws 403 `csrf_invalid`. */
export function assertCsrf(request: Request): void {
  const bound = binding(request.headers);
  const sent = request.headers.get("x-csrf-token");
  const valid =
    request.headers.get("origin") === env().APP_ORIGIN &&
    bound !== null &&
    sent !== null &&
    safeEqual(sent, hmacSha256(env().CSRF_SECRET, bound));
  if (!valid) throw new ApiError("csrf_invalid");
}
