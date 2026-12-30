import { createHash } from "node:crypto";
import { createServer, type Server } from "node:http";
import { listen, sendJson } from "./dev-http";

/**
 * Answers GET /range/<5 hex> like Pwned Passwords, for a short list of its own. Nothing leaves the machine.
 */

/** The app's own rules let all of these through, so only this list can be the reason for a refusal. */
export const LEAKED_PASSWORDS = ["purple monkey dishwasher", "lantern-orbit-kettle", "ｆｕｌｌｗｉｄｔｈ velvet drum"];

/** How often each was seen. Any number above 0 will do. */
const COUNT = 42;
const PADDING = 20;

const sha1 = (value: string): string => createHash("sha1").update(value).digest("hex").toUpperCase();
/** The app looks up the normalised form, so that is what the list holds. */
const hashes = LEAKED_PASSWORDS.map((password) => sha1(password.normalize("NFKC")));

export async function startPasswords(options: { port: number }): Promise<Server> {
  const server = createServer((request, response) => {
    const [, prefix] = /^\/range\/([0-9A-F]{5})$/i.exec(request.url ?? "") ?? [];
    if (request.method !== "GET" || !prefix) return sendJson(response, 400, { message: "GET /range/<5 hex characters>" });
    const start = prefix.toUpperCase();
    const found = hashes.filter((hash) => hash.startsWith(start)).map((hash) => `${hash.slice(5)}:${COUNT}`);
    // The real service adds made-up lines with the count 0 when it is asked for padding.
    const padding = Array.from({ length: PADDING }, (_, index) => `${sha1(`${start} ${index}`).slice(5)}:0`);
    response.writeHead(200, { "Content-Type": "text/plain", "Cache-Control": "no-store" });
    response.end([...found, ...padding].toSorted().join("\r\n"));
  });
  await listen(server, options.port, "leaked passwords");
  return server;
}
