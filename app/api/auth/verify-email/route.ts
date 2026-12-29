import { verifyEmail } from "@/lib/auth/flows";
import { deviceCookie, sessionCookie } from "@/lib/http/cookies";
import { reply, route } from "@/lib/http/route";
import { verifyEmailInput } from "@/lib/schemas/auth";

/** Needs the emailed link and the account's password. Signs the student in. */
export const POST = route(
  { auth: "none", limit: "token_submit", body: verifyEmailInput },
  async ({ request, body, giveTryBack }) => {
    const { sessionToken, device, next } = await verifyEmail(request, body);
    await giveTryBack();
    return reply({ next }, { cookies: [sessionCookie(sessionToken), ...deviceCookie(device)] });
  },
);
