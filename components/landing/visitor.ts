import "server-only";
import { unstable_rethrow } from "next/navigation";
import { currentUser } from "@/lib/auth/require-user";
import { log } from "@/lib/log";

/**
 * Whether a signed-in student is reading. Without a session cookie this asks nothing of the database, so a visitor's
 * page never waits for it. When the database does not answer, the public pages still show, as for a visitor.
 */
export async function hasSession(): Promise<boolean> {
  try {
    return (await currentUser()) !== null;
  } catch (error) {
    unstable_rethrow(error); // Next.js itself throws to say that a page is dynamic
    log.error("public_page_session", {}, error);
    return false;
  }
}
