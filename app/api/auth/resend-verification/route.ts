import { assertEmailAvailable, resendVerification } from "@/lib/auth/flows";
import { background } from "@/lib/http/background";
import { reply, route } from "@/lib/http/route";
import { emailInput } from "@/lib/schemas/auth";

export const POST = route(
  { auth: "none", limit: "email_request", body: emailInput, minMs: 300 },
  async ({ body }) => {
    await assertEmailAvailable("signup");
    background("resend_verification", () => resendVerification(body.email));
    return reply({ ok: true }, { status: 202 });
  },
);
