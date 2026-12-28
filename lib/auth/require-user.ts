import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { readSession, type SessionUser } from "./session";

/** The signed-in user or null, read once per page render. For public pages that adapt to the visitor. */
export const currentUser = cache(async (): Promise<SessionUser | null> => {
  const session = await readSession(await headers());
  return session?.user ?? null;
});

/** How far the person must have got. Each step includes the ones before it. */
export type Stage = "signed_in" | "verified" | "onboarded";

/**
 * The user, for server components. Redirects to /login, /check-email or /welcome when the stage is not
 * reached. App pages use the default; /welcome uses "verified"; /check-email uses "signed_in".
 */
export async function requireUser(stage: Stage = "onboarded"): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (stage !== "signed_in" && !user.emailVerifiedAt) redirect("/check-email");
  if (stage === "onboarded" && !user.onboardedAt) redirect("/welcome");
  return user;
}
