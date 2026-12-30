/** The only error codes the API may answer with (docs/CONTRACT.md section 6). */
const ERRORS = {
  invalid_input: { status: 400, message: "Some of the details are not valid. Check them and try again." },
  unauthenticated: { status: 401, message: "Please sign in to continue." },
  invalid_credentials: { status: 401, message: "Invalid username or password" },
  csrf_invalid: { status: 403, message: "This page is out of date. Refresh it and try again." },
  email_unverified: { status: 403, message: "Verify your email address to continue." },
  not_found: { status: 404, message: "We could not find that." },
  conflict: { status: 409, message: "That clashes with something you already have." },
  limit_reached: { status: 409, message: "You have reached the limit for this." },
  too_large: { status: 413, message: "That is too much data to send at once." },
  rate_limited: { status: 429, message: "Too many tries. Please wait a little and try again." },
  email_paused: { status: 503, message: "We cannot send any more emails today. Please try again tomorrow." },
  internal: { status: 500, message: "Something went wrong on our side. Please try again." },
} as const;

export type ErrorCode = keyof typeof ERRORS;

/** Field path ("title", "impact.2") to a message a student can read. */
export type FieldErrors = Record<string, string>;

export interface ApiErrorOptions {
  /** Shown to the user, so it must never say whether an account exists. */
  message?: string;
  fields?: FieldErrors;
  /** Only to answer 503 with `internal`. */
  status?: number;
  /** Sent as Retry-After. */
  retryAfterSeconds?: number;
}

/** Throw it anywhere inside a route() handler: `throw new ApiError("not_found")`. */
export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly publicMessage: string;
  readonly fields: FieldErrors | undefined;
  readonly retryAfterSeconds: number | undefined;

  constructor(code: ErrorCode, options: ApiErrorOptions = {}) {
    super(code);
    this.name = "ApiError";
    this.code = code;
    this.status = options.status ?? ERRORS[code].status;
    this.publicMessage = options.message ?? ERRORS[code].message;
    this.fields = options.fields;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }

  toResponse(): Response {
    const headers = new Headers();
    if (this.retryAfterSeconds !== undefined) headers.set("Retry-After", String(this.retryAfterSeconds));
    const error = { code: this.code, message: this.publicMessage, ...(this.fields && { fields: this.fields }) };
    return Response.json({ error }, { status: this.status, headers });
  }
}
