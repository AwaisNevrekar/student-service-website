import "server-only";
import { z } from "zod";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** https everywhere; plain http is accepted only for a service on this machine. */
const serviceUrl = z.url().refine((value) => {
  const url = new URL(value);
  return url.protocol === "https:" || (url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname));
}, "must use https");

const SSL_MODES = new Set(["require", "verify-ca", "verify-full"]);

/** Encrypted, or on this machine. Reads the address as the driver does: a `host` in the query wins. */
function isEncryptedOrLocal(address: string): boolean {
  if (!URL.canParse(address)) return false;
  const { hostname, searchParams } = new URL(address);
  if ([hostname, ...searchParams.getAll("host")].every((host) => LOCAL_HOSTS.has(host))) return true;
  const modes = searchParams.getAll("sslmode");
  return modes.length > 0 && modes.every((mode) => SSL_MODES.has(mode));
}

const wholeNumber = z
  .string()
  .regex(/^\d{1,7}$/, "must be a whole number")
  .transform(Number);

const envSchema = z.object({
  APP_ORIGIN: serviceUrl.refine(
    (value) => new URL(value).origin === value,
    "must be an origin only, with no path and no trailing slash",
  ),
  DATABASE_URL: z
    .string()
    .regex(/^postgres(ql)?:\/\//, { error: "must be a postgres:// URL", abort: true })
    .refine(isEncryptedOrLocal, "must end with sslmode=require, verify-ca or verify-full when it is on another machine"),
  /** Some dashboards store line breaks as the two characters \\n. */
  DATABASE_CA: z
    .string()
    .transform((value) => value.replaceAll("\\n", "\n"))
    .refine((value) => value.includes("-----BEGIN CERTIFICATE-----"), "must be a certificate in PEM form")
    .optional(),
  UPSTASH_REDIS_REST_URL: serviceUrl,
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1),
  RESEND_API_KEY: z.string().min(1),
  RESEND_API_URL: serviceUrl.default("https://api.resend.com"),
  EMAIL_FROM: z.string().min(3).max(320),
  EMAIL_MONTHLY_CAP: wholeNumber,
  /** Resend's free plan sends 100 a day. Set it higher on a paid plan. */
  EMAIL_DAILY_CAP: wholeNumber.default(100),
  PWNED_PASSWORDS_URL: serviceUrl.default("https://api.pwnedpasswords.com"),
  CSRF_SECRET: z.string().min(32),
  CRON_SECRET: z.string().min(32),
});

export type Env = Readonly<z.output<typeof envSchema>>;

let cached: Env | undefined;

/**
 * The validated environment. Checked on first use, so `next build` needs no secrets. Throws with the
 * names of the bad variables, never their values.
 */
export function env(): Env {
  if (cached) return cached;
  const input: Record<string, string> = {};
  for (const name of Object.keys(envSchema.shape)) {
    const value = process.env[name];
    if (value) input[name] = value;
  }
  const result = envSchema.safeParse(input);
  if (!result.success) {
    const problems = result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
    throw new Error(`Invalid environment variables. ${problems.join("; ")}`);
  }
  cached = Object.freeze(result.data);
  return cached;
}
