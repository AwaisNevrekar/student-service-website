import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** 32 random bytes as base64url: the shape of every session, email and pre-sign-in token. */
export const randomToken = (): string => randomBytes(32).toString("base64url");

export const isToken = (value: string): boolean => /^[A-Za-z0-9_-]{43}$/.test(value);

export const sha256 = (value: string): string => createHash("sha256").update(value).digest("hex");

export const hmacSha256 = (secret: string, value: string): string =>
  createHmac("sha256", secret).update(value).digest("hex");

/** Constant-time comparison. Both sides are hashed first, so a different length leaks nothing either. */
export function safeEqual(a: string, b: string): boolean {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}
