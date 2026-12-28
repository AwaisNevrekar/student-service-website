import "server-only";
import { BRAND } from "@/lib/brand";
import { env } from "@/lib/env";
import { formatDate, formatTime, localDate } from "@/lib/logic";
import type { EmailMessage } from "../transport";

/** What a template returns. Add `to` and pass it to sendEmail(). */
export type Mail = Omit<EmailMessage, "to">;

/** A sentence, or a sentence that ends with a link written out in full. */
export type MailLine = string | { text: string; url: string };

export interface MailContent {
  subject: string;
  /** The grey text an inbox shows after the subject. */
  preview: string;
  heading: string;
  lines: readonly MailLine[];
  button: { label: string; url: string };
  foot?: MailLine;
}

/** The only way to build a link for an email, so it can never point anywhere but this site. */
export const appUrl = (path: `/${string}`): string => env().APP_ORIGIN + path;

/** `{ day: "Tue 10 Feb", date: "Tue 10 Feb 2026", time: "14:05" }` in the student's timezone. */
export function mailDate(instant: Date, timeZone: string): { day: string; date: string; time: string } {
  const local = localDate(instant, timeZone);
  return { day: formatDate(local, local), date: formatDate(local), time: formatTime(instant, timeZone) };
}

/** A line break in a title must not start a new line that looks like our own words. */
const oneLine = (value: string): string => value.replace(/[\s\p{Cc}]+/gu, " ").trim();

const escapeHtml = (value: string): string =>
  oneLine(value).replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

const asText = (line: MailLine): string => (typeof line === "string" ? oneLine(line) : `${oneLine(line.text)} ${line.url}`);

const link = (url: string): string =>
  `<a href="${escapeHtml(url)}" style="color:#2e0f2b;word-break:break-all">${escapeHtml(url)}</a>`;

const asHtml = (line: MailLine): string =>
  typeof line === "string" ? escapeHtml(line) : `${escapeHtml(line.text)} ${link(line.url)}`;

/**
 * One heading, the text, one button, as HTML and as plain text. Every value is escaped here, so
 * templates pass user text as it is. Nothing is loaded from anywhere: no images, fonts or trackers.
 */
export function renderMail({ subject, preview, heading, lines, button, foot }: MailContent): Mail {
  const paragraph = (html: string, style = "font-size:16px;color:#2e0f2b") =>
    `<p style="margin:0 0 16px;line-height:1.5;${style}">${html}</p>`;
  const small = "font-size:14px;color:#533450";
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="light">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:24px 12px;background:#dfe4ec;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif">
<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(preview)}</div>
<div style="max-width:520px;margin:0 auto;padding:32px 24px;background:#f7f9fc;border-radius:12px;overflow-wrap:anywhere">
<p style="margin:0 0 24px;font-size:14px;font-weight:700;color:#533450">${escapeHtml(BRAND)}</p>
<h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;color:#2e0f2b">${escapeHtml(heading)}</h1>
${lines.map((line) => paragraph(asHtml(line))).join("\n")}
<p style="margin:24px 0"><a href="${escapeHtml(button.url)}" style="display:inline-block;padding:14px 22px;background:#d4f73b;color:#2e0f2b;border-radius:8px;font-size:16px;font-weight:700;text-decoration:none">${escapeHtml(button.label)}</a></p>
${paragraph(`If the button does not work, copy this link into your browser:<br>${link(button.url)}`, small)}
${foot ? paragraph(asHtml(foot), small) : ""}
</div>
</body>
</html>`;
  const text = [heading, ...lines, `${button.label}:`]
    .map(asText)
    .join("\n\n")
    .concat(`\n${button.url}\n`, foot ? `\n${asText(foot)}\n` : "", `\n${BRAND}\n`);
  return { subject: oneLine(subject), html, text };
}
