import type { Metadata } from "next";
import { CheckEmailAfterSignup, CheckEmailSignedIn } from "@/components/auth/CheckEmail";
import { goOn } from "@/components/auth/goOn";
import { currentUser } from "@/lib/auth/require-user";

export const metadata: Metadata = { title: "Check your email" };

export default async function CheckEmailPage() {
  const user = await currentUser();
  if (!user) return <CheckEmailAfterSignup />;
  if (user.emailVerifiedAt) return goOn();
  return <CheckEmailSignedIn email={user.email} />;
}
