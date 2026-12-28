import "server-only";
import { redirect } from "next/navigation";
import { currentUser, requireUser } from "@/lib/auth/require-user";

/** Where signing in would lead now: requireUser() sends an unfinished account to /check-email or /welcome. */
export async function goOn(): Promise<never> {
  await requireUser();
  redirect("/dashboard");
}

/** For /signup and /login. */
export async function goOnIfSignedIn(): Promise<void> {
  if (await currentUser()) await goOn();
}
