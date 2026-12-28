import { deleteAccount, updateAccount } from "@/lib/data/account";
import { clearDeviceCookie, clearSessionCookie } from "@/lib/http/cookies";
import { ApiError } from "@/lib/http/errors";
import { enforceLimits } from "@/lib/http/rate-limit";
import { reply, route } from "@/lib/http/route";
import { deleteAccountInput, updateAccountInput, WRONG_PASSWORD } from "@/lib/schemas/account";

export const PATCH = route(
  { auth: "verified", limit: "api", body: updateAccountInput },
  async ({ userId, user: { timezone }, ip, body }) => {
    // Every all-day event moves with the time zone, so a real change costs far more than the rest.
    if (body.timezone && body.timezone !== timezone) await enforceLimits(["timezone"], { ip, userId });
    const user = await updateAccount(userId, body);
    if (!user) throw new ApiError("not_found");
    return { user };
  },
);

/** Open to unverified students, so that a mistyped address can be given up. */
export const DELETE = route(
  { auth: "session", limit: "password_check", body: deleteAccountInput },
  async ({ userId, body }) => {
    if (!(await deleteAccount(userId, body.password))) {
      throw new ApiError("invalid_credentials", { message: WRONG_PASSWORD, fields: { password: WRONG_PASSWORD } });
    }
    return reply({ ok: true }, { cookies: [clearSessionCookie(), clearDeviceCookie()] });
  },
);
