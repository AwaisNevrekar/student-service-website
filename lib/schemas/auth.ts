import { z } from "./zod";

/** Input of every /api/auth route, with the words of docs/ux/COPY.md 2.1. Safe to import in the browser. */

const username = z
  .string("Enter a username.")
  .trim()
  .min(1, "Enter a username.")
  .min(3, "Use at least 3 characters.")
  .max(24, "Use 24 characters or fewer.")
  .regex(/^[a-zA-Z][a-zA-Z0-9_-]*$/, "Start with a letter. Then use only letters, numbers, - and _.");

const email = z
  .string("Enter your email.")
  .trim()
  .min(1, "Enter your email.")
  .max(254, "Use 254 characters or fewer.")
  .regex(z.regexes.email, "Enter a full email address, like name@example.com.");

const length = (password: string): number => password.normalize("NFKC").length;

/** The length rules only. passwordProblem() on the server repeats them and refuses easy passwords. */
export const newPassword = z
  .string("Enter a password.")
  .min(1, "Enter a password.")
  .refine((value) => length(value) >= 12, "Use at least 12 characters.")
  .refine((value) => length(value) <= 128, "Use at most 128 characters.");

/** The answer to a used, expired, unknown or cut-short link. */
export const LINK_NOT_VALID = "This link does not work any more.";
const token = z.string(LINK_NOT_VALID).regex(/^[A-Za-z0-9_-]{43}$/, LINK_NOT_VALID);

export const signupInput = z.strictObject({
  username,
  email,
  password: newPassword,
  /** Sent by the browser without asking. A zone this server does not know falls back to the default. */
  timezone: z.string().max(64).optional(),
});

/** No length or format rule here: anything wrong gets the same "Invalid username or password". */
export const loginInput = z.strictObject({
  identifier: z.string("Enter your username or email.").trim().min(1, "Enter your username or email."),
  password: z.string("Enter your password.").min(1, "Enter your password."),
});

/** For resend-verification and forgot-password. */
export const emailInput = z.strictObject({ email });

/** The password chosen at sign up. Like sign in: no length rule, a wrong one is PASSWORD_NOT_THIS_ACCOUNT. */
export const verifyEmailInput = z.strictObject({
  token,
  password: z.string("Enter your password.").min(1, "Enter your password."),
});

/** The answer to a live confirmation link with another password. The link keeps working. */
export const PASSWORD_NOT_THIS_ACCOUNT = "That password does not match this account.";

export const resetPasswordInput = z.strictObject({ token, password: newPassword });

export type SignupInput = z.output<typeof signupInput>;
export type LoginInput = z.output<typeof loginInput>;
export type VerifyEmailInput = z.output<typeof verifyEmailInput>;

/** `next` in the answer of POST /api/auth/login, and of /verify-email without "/check-email". */
export type NextPage = "/check-email" | "/welcome" | "/dashboard";
