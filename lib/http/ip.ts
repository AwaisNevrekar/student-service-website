import "server-only";
import { isIP } from "node:net";

/** IPv6 users own a whole /64, so limits count the /64. Otherwise one person has endless addresses. */
function network(address: string): string {
  const [left = "", right] = address.split("::");
  const head = left ? left.split(":") : [];
  const tail = right ? right.split(":") : [];
  const missing = right === undefined ? 0 : 8 - head.length - tail.length;
  const groups = [...head, ...Array<string>(Math.max(missing, 0)).fill("0"), ...tail];
  return `${groups
    .slice(0, 4)
    .map((group) => parseInt(group, 16).toString(16))
    .join(":")}::/64`;
}

/**
 * The client address used for rate limits and security logs: the first x-forwarded-for entry. The host
 * must overwrite that header (Vercel does), or a client could choose its own address.
 */
export function clientIp(request: Request): string {
  const first = (request.headers.get("x-forwarded-for") ?? "").split(",", 1)[0]?.trim() ?? "";
  const address = first.replace(/^::ffff:(?=\d+\.)/i, "");
  switch (isIP(address)) {
    case 4:
      return address;
    case 6:
      return network(address);
    default:
      return "unknown";
  }
}
