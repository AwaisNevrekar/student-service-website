import "server-only";
import { createHash } from "node:crypto";
import { env } from "@/lib/env";
import { log } from "@/lib/log";
import { normalise } from "./password";

/** How long a visitor may wait for the service. A new connection to it was seen to take 0.9 to 1.6 seconds. */
const TIMEOUT_MS = 3_000;
/** The rest of a SHA-1 and how often it was seen in leaks. Padding lines have the count 0. */
const LINE = /^([0-9A-F]{35}):(\d+)$/;

/**
 * Whether this password is in Pwned Passwords, the public list of leaked passwords. Only the first 5 characters of its
 * SHA-1 leave this server, which thousands of passwords share; the rest is compared here. When the service gives no
 * proper answer the password counts as not leaked, because nobody's sign-up may depend on it.
 */
export async function isLeaked(password: string): Promise<boolean> {
  // SHA-1 because that is what the service looks up by. Passwords are stored as argon2id only (password.ts).
  const hash = createHash("sha1").update(normalise(password)).digest("hex").toUpperCase();
  try {
    const response = await fetch(`${env().PWNED_PASSWORDS_URL}/range/${hash.slice(0, 5)}`, {
      // With padding, the size of the encrypted answer does not give away which part of the list was asked for.
      headers: { "Add-Padding": "true", "User-Agent": "password-check" },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return unavailable(`status ${response.status}`);
    const lines = (await response.text()).trim().split(/\r?\n/).map((line) => LINE.exec(line));
    if (lines.includes(null)) return unavailable("unexpected answer");
    return lines.some((line) => line?.[1] === hash.slice(5) && Number(line[2]) > 0);
  } catch (error) {
    // Only the kind of error: its message could hold the address, and with it a part of the hash.
    return unavailable(error instanceof Error ? error.name : "unknown");
  }
}

function unavailable(reason: string): false {
  log.error("leak_check_unavailable", { reason });
  return false;
}
