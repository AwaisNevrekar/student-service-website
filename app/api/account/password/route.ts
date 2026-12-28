import { assertPasswordAllowed, sendPasswordChanged } from "@/lib/auth/flows";
import { changePassword } from "@/lib/data/account";
import { background } from "@/lib/http/background";
import { sessionCookie } from "@/lib/http/cookies";
import { ApiError } from "@/lib/http/errors";
import { reply, route } from "@/lib/http/route";
import { changePasswordInput, WRONG_PASSWORD } from "@/lib/schemas/account";

export const POST = route(
  { auth: "session", limit: ["login", "email_send"], body: changePasswordInput },
  async ({ userId, user, body }) => {
    assertPasswordAllowed("newPassword", body.newPassword, user);
    const sessionToken = await changePassword(userId, body);
    if (!sessionToken) {
      throw new ApiError("invalid_credentials", {
        message: WRONG_PASSWORD,
        fields: { currentPassword: WRONG_PASSWORD },
      });
    }
    const changedAt = new Date();
    background("password_changed_email", () => sendPasswordChanged(user, changedAt));
    return reply({ ok: true }, { cookies: [sessionCookie(sessionToken)] });
  },
);
