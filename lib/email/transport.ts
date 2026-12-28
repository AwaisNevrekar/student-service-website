import "server-only";
import { z } from "zod";
import { env } from "@/lib/env";
import { log } from "@/lib/log";
import { releaseEmail, reserveEmail, type EmailPurpose } from "./cap";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export type SendResult =
  | { status: "sent" }
  /** The monthly cap is reached. A signed-in route answers 503 `email_paused`. */
  | { status: "paused" }
  /** `retry` is true when the same idempotency key may work later. */
  | { status: "failed"; retry: boolean };

const errorBody = z.object({ name: z.string() });

/**
 * The only way to send an email. Counts it against the monthly cap, then calls Resend. Never throws for
 * a delivery problem. With the same `idempotencyKey`, Resend sends at most one email in 24 hours.
 */
export async function sendEmail(
  message: EmailMessage,
  options: { purpose: EmailPurpose; idempotencyKey: string },
): Promise<SendResult> {
  const month = await reserveEmail(options.purpose);
  if (!month) {
    log.warn("mail_cap_reached", { purpose: options.purpose });
    return { status: "paused" };
  }

  let response: Response;
  try {
    response = await fetch(`${env().RESEND_API_URL}/emails`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env().RESEND_API_KEY}`,
        "Content-Type": "application/json",
        "Idempotency-Key": options.idempotencyKey,
      },
      body: JSON.stringify({
        from: env().EMAIL_FROM,
        to: [message.to],
        subject: message.subject.replace(/\s+/g, " "),
        html: message.html,
        text: message.text,
      }),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    // Unknown outcome: it may have been sent, so it stays counted.
    log.error("mail_unreachable", { purpose: options.purpose }, error);
    return { status: "failed", retry: true };
  }
  if (response.ok) return { status: "sent" };

  const parsed = errorBody.safeParse(await response.json().catch(() => null));
  const reason = parsed.success ? parsed.data.name : "unknown";
  await releaseEmail(month, options.purpose);
  // Resend has already accepted an email under this key, with other wording. Sending again would repeat it.
  if (reason === "invalid_idempotent_request") return { status: "sent" };
  log.error("mail_refused", { purpose: options.purpose, status: response.status, reason });
  // 401 and 403 are our own setup, a wrong key or a domain that is not verified yet, and not this email.
  const retry =
    [401, 403, 429].includes(response.status) ||
    response.status >= 500 ||
    reason === "concurrent_idempotent_requests";
  return { status: "failed", retry };
}
