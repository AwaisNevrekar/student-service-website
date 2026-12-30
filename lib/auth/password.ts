import "server-only";
import { hash, verify } from "@node-rs/argon2";
import { ZxcvbnFactory } from "@zxcvbn-ts/core";
import { adjacencyGraphs, dictionary } from "@zxcvbn-ts/language-common";
import { withoutLocalWords } from "./local-words";

/** Argon2id is the library's default algorithm; a unit test checks that and these costs. */
const COST = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;

/** The hash of a random password nobody knows, with the same costs as a real one. */
const DUMMY_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$yYqa89+MF0CY5bYMTIycGw$skMHURlyP4ZKuU2JTY7+Gpm1Cw4JgaTyrlC/dKGOtXY";

/** The same characters typed on two devices can be encoded differently, so every use is normalised. */
export const normalise = (password: string): string => password.normalize("NFKC");

export const hashPassword = (password: string): Promise<string> => hash(normalise(password), COST);

/**
 * Checks a password. Pass null when the user does not exist: it does the same work and answers false,
 * so the response time says nothing about whether the account exists.
 */
export async function verifyPassword(passwordHash: string | null, password: string): Promise<boolean> {
  const matches = await verify(passwordHash ?? DUMMY_HASH, normalise(password));
  return matches && passwordHash !== null;
}

let estimator: ZxcvbnFactory | undefined;
let breached: Set<string> | undefined;

/** A guess count under 10^8: a common password, or one with predictable digits and symbols added. */
const WEAKEST_ALLOWED_SCORE = 3;
/** How much must be left without the student's own words and the local ones. */
const MIN_REST = 8;
const TOO_EASY = "This password is too easy to guess. Try a few unrelated words.";

/**
 * Null when the password is acceptable, otherwise one sentence for the password field. It depends only
 * on what the visitor typed, so it reveals nothing about existing accounts.
 */
export function passwordProblem(password: string, identity: { username: string; email: string }): string | null {
  const candidate = normalise(password);
  if (candidate.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  if (candidate.length > PASSWORD_MAX) return `Use at most ${PASSWORD_MAX} characters.`;

  const lower = candidate.toLowerCase();
  const local = identity.email.split("@")[0] ?? "";
  const personal = [identity.username, identity.email, local, ...local.split(/[^\p{L}\p{N}]+/u)]
    .map((part) => part.trim().toLowerCase())
    .filter((part) => part.length >= 3);
  // Longest first, so "sara.ali" goes before "sara". What is left must still be a password by itself.
  const rest = personal
    .toSorted((a, b) => b.length - a.length)
    .reduce((left, part) => left.replaceAll(part, ""), lower);
  if (rest !== lower && rest.length < MIN_REST) return "Do not build your password from your username or email.";
  // "Dubai2024!!!" is one word: the year and the signs at the end are what everybody adds.
  const other = withoutLocalWords(rest);
  if (other !== rest && other.replace(/\P{L}+$/u, "").length < MIN_REST) return TOO_EASY;

  breached ??= new Set(dictionary["passwords-common"]);
  estimator ??= new ZxcvbnFactory({ dictionary, graphs: adjacencyGraphs });
  if (breached.has(lower) || estimator.check(candidate, personal).score < WEAKEST_ALLOWED_SCORE) {
    return TOO_EASY;
  }
  return null;
}
