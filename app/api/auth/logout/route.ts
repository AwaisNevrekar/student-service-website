import { deleteSession } from "@/lib/auth/session";
import { clearSessionCookie } from "@/lib/http/cookies";
import { reply, route } from "@/lib/http/route";

export const POST = route({ auth: "session", limit: "api" }, async ({ sessionTokenHash }) => {
  await deleteSession(sessionTokenHash);
  return reply({ ok: true }, { cookies: [clearSessionCookie()] });
});
