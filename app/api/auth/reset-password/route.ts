import { rememberDevice } from "@/lib/auth/device";
import { resetPassword, sendPasswordChanged } from "@/lib/auth/flows";
import { background } from "@/lib/http/background";
import { deviceCookie } from "@/lib/http/cookies";
import { reply, route } from "@/lib/http/route";
import { resetPasswordInput } from "@/lib/schemas/auth";

/** Creates no session: the student signs in with the new password. */
export const POST = route({ auth: "none", limit: "token_submit", body: resetPasswordInput }, async ({ body, giveTryBack }) => {
  const user = await resetPassword(body.token, body.password);
  await giveTryBack();
  const changedAt = new Date();
  background("password_changed_email", () => sendPasswordChanged(user, changedAt));
  return reply({ ok: true }, { cookies: deviceCookie(rememberDevice(user)) });
});
