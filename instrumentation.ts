/** Next.js calls this once when a server starts, before the first request. */
export async function register(): Promise<void> {
  const { NODE_ENV, NEXT_RUNTIME, NEXT_PHASE, VERCEL } = process.env;
  if (NODE_ENV !== "production" || VERCEL || NEXT_PHASE === "phase-production-build") return;
  if (NEXT_RUNTIME === "nodejs") {
    const { log } = await import("@/lib/log");
    log.error("client_address_not_trusted", {
      reason: "This is not Vercel. If the host does not overwrite x-forwarded-for, no limit by address works (docs/DEPLOYMENT.md).",
    });
  }
}
