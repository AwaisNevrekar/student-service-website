import { signIn } from "@/lib/auth/flows";
import { sessionCookie } from "@/lib/http/cookies";
import { ApiError } from "@/lib/http/errors";
import { reply, route } from "@/lib/http/route";
import { loginInput } from "@/lib/schemas/auth";

export const POST = route(
  { auth: "none", limit: "login", body: loginInput, minMs: 300 },
  async ({ request, body }) => {
    const signedIn = await signIn(request, body);
    if (!signedIn) throw new ApiError("invalid_credentials");
    return reply({ next: signedIn.next }, { cookies: [sessionCookie(signedIn.sessionToken)] });
  },
);
