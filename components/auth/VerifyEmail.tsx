"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/Button";
import { FormError } from "@/components/ui/FormError";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { api } from "@/lib/client/api";
import { verifyEmailInput, type NextPage } from "@/lib/schemas/auth";
import styles from "./auth.module.css";
import { ResendLink } from "./ResendLink";
import { CardMark, useStrike } from "./Stage";
import { useForm } from "./useForm";
import { useLinkToken } from "./useLinkToken";
import { emptyPassword, leaveTo } from "./visit";

/** Confirms the address and signs in. The link alone is not enough: a stranger may have typed this address. */
export function VerifyEmail() {
  const [token, dropToken] = useLinkToken();
  const strike = useStrike();
  const { form, state, errors, failure, round } = useForm({
    schema: verifyEmailInput,
    read: (element) => ({ token, password: new FormData(element).get("password") }),
    send: async (input, element) => {
      const answer = await api<{ next: NextPage }>("POST", "/api/auth/verify-email", input);
      if (answer.ok) {
        await strike("Done");
        return leaveTo(answer.data.next);
      }
      if (answer.error.fields.token) dropToken();
      if (answer.error.code === "invalid_credentials") emptyPassword(element);
      return answer.error;
    },
  });

  // The form was sent and the link turned out to be dead: the button that was pressed is gone, and the heading says why.
  const heading = useRef<HTMLHeadingElement>(null);
  const refused = token === null && round > 0;
  useEffect(() => {
    if (refused) heading.current?.focus();
  }, [refused]);

  if (token === null) {
    return (
      <div className={styles.page} key="dead">
        <h1 ref={heading} tabIndex={-1} className="enter-settle">This link does not work any more</h1>
        <p className={styles.lead}>Links work once, for 60 minutes. If you already confirmed your email, sign in.</p>
        <Button href="/login" variant="accent" size="l" block>
          Sign in
        </Button>
        <div className={styles.help}>
          <section>
            <ResendLink />
          </section>
        </div>
      </div>
    );
  }
  return (
    <div className={styles.page}>
      <h1 className="enter-settle">Confirm your email</h1>
      <p className={styles.lead}>Type the password you chose when you signed up.</p>
      <form {...form} className={styles.form}>
        <PasswordInput label="Password" name="password" autoComplete="current-password" error={errors.password} />
        <p className={styles.wayOut}>
          {failure?.code === "invalid_credentials" ? (
            <Link href="/forgot-password" className="link">
              Set a new password
            </Link>
          ) : null}
        </p>
        <FormError key={round} error={failure} />
        <Button type="submit" variant="accent" size="l" block state={state}>
          Confirm and sign in
        </Button>
      </form>
      <CardMark />
    </div>
  );
}
