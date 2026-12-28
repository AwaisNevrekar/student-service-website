import { createServer, type Server } from "node:http";
import { listen, readText, sendJson } from "./dev-http";

/**
 * A small server that speaks the part of the Upstash REST protocol this app uses: single commands,
 * /pipeline and /multi-exec, with sorted sets and expiry. In memory only; for local work and tests.
 */

type Reply = string | number | null | string[];
interface SortedSet {
  scores: Map<string, number>;
  expiresAt: number;
}

export async function startRedis(options: { port: number; token: string }): Promise<Server> {
  const sets = new Map<string, SortedSet>();

  const live = (key: string): SortedSet | undefined => {
    const set = sets.get(key);
    if (set && (set.scores.size === 0 || set.expiresAt <= Date.now())) {
      sets.delete(key);
      return undefined;
    }
    return set;
  };
  const ordered = (set: SortedSet | undefined) =>
    [...(set?.scores ?? [])].sort(([a, x], [b, y]) => x - y || (a < b ? -1 : a > b ? 1 : 0));
  const number = (value: string): number => {
    if (value === "-inf") return -Infinity;
    if (value === "+inf" || value === "inf") return Infinity;
    const parsed = Number(value);
    if (value === "" || Number.isNaN(parsed)) throw new Error("ERR value is not a valid float");
    return parsed;
  };

  function run(command: unknown): Reply {
    if (!Array.isArray(command) || command.length === 0) throw new Error("ERR empty command");
    const [name = "", key = "", ...args] = command.map(String);
    switch (name.toUpperCase()) {
      case "PING":
        return "PONG";
      case "FLUSHDB":
        sets.clear();
        return "OK";
      case "DEL":
        return [key, ...args].filter((each) => sets.delete(each)).length;
      case "ZADD": {
        const set = live(key) ?? { scores: new Map<string, number>(), expiresAt: Infinity };
        sets.set(key, set);
        let added = 0;
        for (let i = 0; i < args.length; i += 2) {
          const member = args[i + 1];
          if (member === undefined) throw new Error("ERR syntax error");
          if (!set.scores.has(member)) added += 1;
          set.scores.set(member, number(args[i] ?? ""));
        }
        return added;
      }
      case "ZREM":
        return args.filter((member) => live(key)?.scores.delete(member)).length;
      case "ZREMRANGEBYSCORE": {
        const [min, max] = [number(args[0] ?? ""), number(args[1] ?? "")];
        const gone = ordered(live(key)).filter(([, score]) => score >= min && score <= max);
        for (const [member] of gone) sets.get(key)?.scores.delete(member);
        return gone.length;
      }
      case "ZCARD":
        return live(key)?.scores.size ?? 0;
      case "ZRANGE": {
        const all = ordered(live(key));
        const [start, stop] = [number(args[0] ?? ""), number(args[1] ?? "")];
        const from = start < 0 ? Math.max(all.length + start, 0) : start;
        const to = stop < 0 ? all.length + stop : stop;
        const withScores = args[2]?.toUpperCase() === "WITHSCORES";
        return all.slice(from, to + 1).flatMap(([member, score]) => (withScores ? [member, String(score)] : [member]));
      }
      case "PEXPIRE": {
        const set = live(key);
        if (!set) return 0;
        set.expiresAt = Date.now() + number(args[0] ?? "");
        return 1;
      }
      default:
        throw new Error(`ERR unknown command '${name}'`);
    }
  }

  const attempt = (command: unknown): { result: Reply } | { error: string } => {
    try {
      return { result: run(command) };
    } catch (error) {
      return { error: error instanceof Error ? error.message : "ERR" };
    }
  };

  const server = createServer(async (request, response) => {
    if (request.headers.authorization !== `Bearer ${options.token}`) {
      return sendJson(response, 401, { error: "WRONGPASS invalid or missing auth token" });
    }
    let body: unknown;
    try {
      body = JSON.parse(await readText(request));
    } catch {
      return sendJson(response, 400, { error: "ERR failed to parse command" });
    }
    const { pathname } = new URL(request.url ?? "/", "http://local");
    // Node runs one request's commands to the end before the next, which is what makes MULTI atomic here.
    if ((pathname === "/multi-exec" || pathname === "/pipeline") && Array.isArray(body)) {
      return sendJson(response, 200, body.map(attempt));
    }
    if (pathname !== "/") return sendJson(response, 404, { error: "ERR unknown path" });
    const outcome = attempt(body);
    sendJson(response, "error" in outcome ? 400 : 200, outcome);
  });
  await listen(server, options.port, "Redis");
  return server;
}
