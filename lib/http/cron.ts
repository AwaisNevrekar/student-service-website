import "server-only";
import { env } from "@/lib/env";
import { safeEqual } from "./crypto";
import { ApiError } from "./errors";

/** First line of every /api/cron handler. Throws 401 unless the caller sent `Bearer CRON_SECRET`. */
export function assertCron(request: Request): void {
  if (!safeEqual(request.headers.get("authorization") ?? "", `Bearer ${env().CRON_SECRET}`)) {
    throw new ApiError("unauthenticated");
  }
}
