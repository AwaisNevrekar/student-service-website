import { assertEmailAvailable, assertPasswordAllowed, signUp } from "@/lib/auth/flows";
import { background } from "@/lib/http/background";
import { reply, route } from "@/lib/http/route";
import { signupInput } from "@/lib/schemas/auth";

/** The same answer for a new, a known and an unconfirmed address. Only the email tells them apart. */
export const POST = route(
  { auth: "none", limit: "signup", body: signupInput, minMs: 300 },
  async ({ body }) => {
    await assertPasswordAllowed("password", body.password, body);
    await assertEmailAvailable("signup");
    background("signup", () => signUp(body));
    return reply({ ok: true }, { status: 202 });
  },
);
