import type { Metadata } from "next";
import Link from "next/link";
import styles from "@/components/auth/auth.module.css";
import { goOnIfSignedIn } from "@/components/auth/goOn";
import { SignupForm } from "@/components/auth/SignupForm";

export const metadata: Metadata = { title: "Create your account" };

export default async function SignupPage() {
  await goOnIfSignedIn();
  return (
    <div className={styles.page}>
      <h1 className="enter-settle">Create your account</h1>
      <SignupForm />
      <div className={styles.foot}>
        <p>
          Already have an account?{" "}
          <Link href="/login" className="link">
            Sign in
          </Link>
        </p>
        <p>
          See what we store on the{" "}
          <Link href="/privacy" className="link">
            Privacy page
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
