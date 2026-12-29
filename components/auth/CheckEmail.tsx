"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { DeleteAccount } from "@/components/settings/DeleteAccount";
import { Button } from "@/components/ui/Button";
import { FormError } from "@/components/ui/FormError";
import { useAsyncButton } from "@/components/ui/useAsyncButton";
import { api, type ApiFailure } from "@/lib/client/api";
import { useSameStudent } from "@/lib/client/session";
import styles from "./auth.module.css";
import { ResendLink, useKeptEmail } from "./ResendLink";
import { useStrike } from "./Stage";
import { leaveTo, takeSignup } from "./visit";

/** Just after sign up, or whenever somebody without a session opens the page. It never says what the server found. */
export function CheckEmailAfterSignup() {
  const email = useKeptEmail();
  const strike = useStrike();
  useEffect(() => {
    if (takeSignup()) void strike();
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className={styles.page}>
      <h1 className="enter-settle">Check your email</h1>
      <p className={styles.lead}>
        {email ? (
          <>
            We are sending a message to <strong>{email}</strong>. It tells you what to do next.
          </>
        ) : (
          "We are sending you a message. It tells you what to do next."
        )}
      </p>
      <Button href="/login" variant="accent" size="l" block>
        Sign in
      </Button>
      <div className={styles.help}>
        <NoEmail />
        <section aria-labelledby="wrong-address">
          <h2 id="wrong-address">Wrong address?</h2>
          <p>
            <Link href="/signup" className="link">
              Create your account again with the right address.
            </Link>
          </p>
        </section>
      </div>
    </div>
  );
}

function NoEmail({ account }: { account?: string }) {
  return (
    <section aria-labelledby="no-email">
      <h2 id="no-email">No email?</h2>
      <p>It can take a few minutes. Look in your spam or junk folder too.</p>
      <ResendLink account={account} />
    </section>
  );
}

/** Signed in, but the address is not confirmed yet. */
export function CheckEmailSignedIn({ email }: { email: string }) {
  useSameStudent();
  const check = useAsyncButton();
  const out = useAsyncButton();
  const [problem, setProblem] = useState<ApiFailure | null>(null);
  const signOut = async () => {
    const answer = await api("POST", "/api/auth/logout");
    if (answer.ok) return leaveTo("/login");
    setProblem(answer.error);
    return false;
  };
  return (
    <div className={styles.page}>
      <h1 className="enter-settle">Confirm your email to continue</h1>
      <p className={styles.lead}>
        We sent a link to <strong>{email}</strong>. Open it and press the button there.
      </p>
      {/* A full load: a link would show the redirect that was fetched before the email was confirmed. */}
      <Button variant="accent" size="l" block state={check.state} onClick={() => void check.run(() => leaveTo("/dashboard"))}>
        I have confirmed it
      </Button>
      <div className={styles.help}>
        <NoEmail account={email} />
        <section aria-labelledby="wrong-address">
          <h2 id="wrong-address">Wrong address?</h2>
          <p>Delete this account, then create it again with the right address.</p>
          <FormError error={problem} />
          <div className={styles.row}>
            <DeleteAccount />
            <Button variant="ghost" state={out.state} onClick={() => void out.run(signOut)}>
              Sign out
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
