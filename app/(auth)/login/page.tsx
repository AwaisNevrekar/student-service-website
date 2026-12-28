import type { Metadata } from "next";
import Link from "next/link";
import styles from "@/components/auth/auth.module.css";
import { goOnIfSignedIn } from "@/components/auth/goOn";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  await goOnIfSignedIn();
  return (
    <div className={styles.page}>
      <h1 className="enter-settle">Sign in</h1>
      <LoginForm />
      <div className={styles.foot}>
        <p>
          <Link href="/forgot-password" className="link">
            Forgot your password?
          </Link>
        </p>
        <p>
          New here?{" "}
          <Link href="/signup" className="link">
            Create your account
          </Link>
        </p>
      </div>
    </div>
  );
}
