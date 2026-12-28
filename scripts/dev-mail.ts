import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { listen, readText, sendJson } from "./dev-http";

/**
 * Answers POST /emails like Resend, but keeps every email in a local inbox. Nothing leaves the machine.
 *   GET /        a readable inbox        GET /inbox     the same as JSON, newest first
 *   DELETE /inbox  empties it
 */

export interface InboxEmail {
  id: string;
  from: string;
  to: string[];
  subject: string;
  html: string;
  text: string;
  idempotencyKey: string | null;
  receivedAt: string;
}

const KEEP = 200;
const DAY = 24 * 60 * 60 * 1000;
const isText = (value: unknown): value is string => typeof value === "string" && value !== "";

export async function startMail(options: { port: number; apiKey: string; file: string }): Promise<Server> {
  let inbox: InboxEmail[] = existsSync(options.file)
    ? (JSON.parse(readFileSync(options.file, "utf8")) as InboxEmail[])
    : [];
  const seen = new Map<string, { payload: string; id: string; at: number }>();
  const save = () => writeFileSync(options.file, JSON.stringify(inbox, null, 2));

  const server = createServer(async (request, response) => {
    // A web page in the same browser must not read or empty the inbox through a rebound host name.
    if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(request.headers.host ?? "")) {
      return sendJson(response, 403, { name: "forbidden", message: "Local use only" });
    }
    const { pathname } = new URL(request.url ?? "/", "http://local");
    const route = `${request.method} ${pathname}`;

    if (route === "GET /") {
      response.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:",
      });
      return response.end(page(inbox));
    }
    if (route === "GET /inbox") return sendJson(response, 200, inbox);
    if (route === "DELETE /inbox") {
      inbox = [];
      save();
      return sendJson(response, 200, { deleted: true });
    }
    if (route !== "POST /emails") return sendJson(response, 404, { name: "not_found", message: "Not found" });

    if (request.headers.authorization !== `Bearer ${options.apiKey}`) {
      return sendJson(response, 401, { name: "invalid_api_key", message: "API key is invalid" });
    }
    const payload = await readText(request);
    let mail: Record<string, unknown>;
    try {
      mail = JSON.parse(payload) as Record<string, unknown>;
    } catch {
      return sendJson(response, 400, { name: "validation_error", message: "Body is not JSON" });
    }
    const to = [mail.to].flat();
    if (!isText(mail.from) || !isText(mail.subject) || !to.every(isText) || !(isText(mail.html) || isText(mail.text))) {
      return sendJson(response, 422, { name: "missing_required_field", message: "from, to, subject and html or text" });
    }

    const key = request.headers["idempotency-key"];
    const idempotencyKey = typeof key === "string" ? key : null;
    const earlier = idempotencyKey ? seen.get(idempotencyKey) : undefined;
    if (earlier && Date.now() - earlier.at < DAY) {
      return earlier.payload === payload
        ? sendJson(response, 200, { id: earlier.id })
        : sendJson(response, 409, { name: "invalid_idempotent_request", message: "Key used with another payload" });
    }
    const id = randomUUID();
    if (idempotencyKey) seen.set(idempotencyKey, { payload, id, at: Date.now() });
    inbox = [
      {
        id,
        from: mail.from,
        to,
        subject: mail.subject,
        html: isText(mail.html) ? mail.html : "",
        text: isText(mail.text) ? mail.text : "",
        idempotencyKey,
        receivedAt: new Date().toISOString(),
      },
      ...inbox,
    ].slice(0, KEEP);
    save();
    sendJson(response, 200, { id });
  });
  await listen(server, options.port, "mail");
  return server;
}

const escape = (value: string): string =>
  value.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

/** Shows the plain text, with its links clickable, and the HTML version in a frame that cannot run scripts. */
function page(inbox: InboxEmail[]): string {
  const items = inbox.map((mail) => {
    const text = escape(mail.text).replace(
      /https?:\/\/[^\s<]+/g,
      (url) => `<a href="${url}" target="_blank" rel="noreferrer">${url}</a>`,
    );
    return `<article><h2>${escape(mail.subject)}</h2>
<p>To ${escape(mail.to.join(", "))} &middot; ${escape(new Date(mail.receivedAt).toLocaleString())}</p>
<pre>${text}</pre>
<details><summary>HTML version</summary><iframe sandbox="allow-popups" srcdoc="${escape(mail.html)}"></iframe></details></article>`;
  });
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Local inbox (${inbox.length})</title>
<style>body{font:16px/1.5 system-ui;max-width:44rem;margin:2rem auto;padding:0 1rem}
article{border-top:1px solid #999;padding:1rem 0}h2{margin:0;font-size:1.1rem}
pre{white-space:pre-wrap;overflow-wrap:anywhere}iframe{width:100%;height:24rem;border:1px solid #999}</style>
<h1>Local inbox</h1>${items.join("") || "<p>No emails yet. Reload after sending one.</p>"}</html>`;
}
