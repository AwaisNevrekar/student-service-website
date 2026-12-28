import "server-only";

/** Structured logs: one JSON object per line. Never pass personal data; what slips through is masked. */

export type LogFields = Record<string, string | number | boolean | null | undefined>;

const SENSITIVE_KEY = /pass(word|wd)?|token|secret|cookie|authorization|email|api_?key/i;
const EMAIL = /[^\s"'<>(),;:=]+@[^\s"'<>(),;:]+/g;
const PASSWORD_HASH = /\$argon2\S+/g;
/** Session, email and CSRF tokens are 43 or more characters; a UUID (36) stays readable. */
const LONG_SECRET = /[A-Za-z0-9_-]{43,}/g;
const MAX_VALUE = 1000;

function mask(value: string): string {
  return value
    .replace(PASSWORD_HASH, "[redacted]")
    .replace(EMAIL, "[email]")
    .replace(LONG_SECRET, "[redacted]")
    .slice(0, MAX_VALUE);
}

function describeError(error: unknown, depth = 0): object | string {
  if (!(error instanceof Error)) return mask(String(error));
  const extra = error as Error & Record<string, unknown>;
  // A Drizzle query error puts every bound value in its message. Log the statement without them.
  const query = typeof extra.query === "string" ? extra.query : undefined;
  return {
    name: error.name,
    message: mask(query ? `Failed query: ${query}` : error.message),
    // Postgres fields that name the problem. `detail` is left out: it quotes row values.
    ...(typeof extra.code === "string" && { code: extra.code }),
    ...(typeof extra.constraint === "string" && { constraint: extra.constraint }),
    ...(typeof extra.table === "string" && { table: extra.table }),
    stack: (error.stack ?? "")
      .split("\n")
      .filter((line) => /^\s+at /.test(line))
      .slice(0, 12)
      .map((line) => mask(line.trim())),
    ...(error.cause !== undefined && depth < 3 && { cause: describeError(error.cause, depth + 1) }),
  };
}

function write(level: "info" | "warn" | "error", event: string, fields: LogFields, error?: unknown): void {
  const line: Record<string, unknown> = { time: new Date().toISOString(), level, event };
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    if (SENSITIVE_KEY.test(key)) line[key] = "[redacted]";
    else line[key] = typeof value === "string" ? mask(value) : value;
  }
  if (error !== undefined) line.error = describeError(error);
  const stream = level === "info" ? process.stdout : process.stderr;
  stream.write(`${JSON.stringify(line)}\n`);
}

export const log = {
  info: (event: string, fields: LogFields = {}) => write("info", event, fields),
  warn: (event: string, fields: LogFields = {}, error?: unknown) => write("warn", event, fields, error),
  error: (event: string, fields: LogFields = {}, error?: unknown) => write("error", event, fields, error),
};
