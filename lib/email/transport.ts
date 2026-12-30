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

const errorBody = z.object({ name: z.string() });

/**
 * The only way to send an email. Counts it against the caps, then calls Resend once. Never throws for a delivery
 * problem, and logs it. "paused" means that a cap is reached, so nothing left this server.
 */
export async function sendEmail(message: EmailMessage, purpose: EmailPurpose): Promise<"sent" | "paused" | "failed"> {
  const reservation = await reserveEmail(purpose);
  if (!reservation) {
    log.warn("mail_cap_reached", { purpose });
    return "paused";
  }

  let response: Response;
  try {
    response = await fetch(`${env().RESEND_API_URL}/emails`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env().RESEND_API_KEY}`, "Content-Type": "application/json" },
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
    log.error("mail_unreachable", { purpose }, error);
    return "failed";
  }
  if (response.ok) return "sent";

  const parsed = errorBody.safeParse(await response.json().catch(() => null));
  await releaseEmail(reservation);
  log.error("mail_refused", { purpose, status: response.status, reason: parsed.success ? parsed.data.name : "unknown" });
  return "failed";
}
