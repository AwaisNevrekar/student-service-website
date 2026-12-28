import { toast } from "@/components/ui/Toast";
import { api } from "@/lib/client/api";

/** Ends the session here. A full page load on purpose: nothing of the student may stay in memory. */
export async function signOut(): Promise<void> {
  const answer = await api("POST", "/api/auth/logout");
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  if (answer.ok) location.assign("/login");
  // Already signed out: api() goes to /login by itself.
  else if (answer.error.code !== "unauthenticated") toast({ title: answer.error.message, tone: "problem" });
}
