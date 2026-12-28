import "server-only";
import { after } from "next/server";
import { log } from "@/lib/log";

/**
 * Runs work after the response has gone out, so its result and its duration are invisible to the client.
 * Failures are logged under `name`, never thrown. Not retried: the user must be able to ask again.
 */
export function background(name: string, work: () => Promise<void>): void {
  after(async () => {
    try {
      await work();
    } catch (error) {
      log.error("background_failed", { task: name }, error);
    }
  });
}
