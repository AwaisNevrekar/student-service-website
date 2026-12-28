"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { api } from "@/lib/client/api";
import { emailInput } from "@/lib/schemas/auth";
import styles from "./auth.module.css";
import { BackToSignIn } from "./links";
import { useForm } from "./useForm";

/** The answer is the same for every address, so this page cannot tell anyone who has an account. */
export function ForgotPassword() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const { form, state, errors, failure, round } = useForm({
    schema: emailInput,
    read: (element) => (sentTo ? { email: sentTo } : Object.fromEntries(new FormData(element))),
    send: async (input) => {
      const answer = await api("POST", "/api/auth/forgot-password", input);
      if (!answer.ok) return answer.error;
      setSentTo(input.email);
      return null;
    },
  });
  useEffect(() => {
    if (sentTo) heading.current?.focus();
  }, [sentTo]);

  return (
    <div className={styles.page}>
      <h1 ref={heading} tabIndex={-1} className="enter-settle">
        {sentTo ? "Check your email" : "Forgot your password?"}
      </h1>
      <p className={styles.lead}>
        {sentTo
          ? `If ${sentTo} has an account, a link is on its way. It works for 60 minutes. Look in your spam or junk folder too.`
          : "Enter the email you signed up with. We will send you a link to choose a new password."}
      </p>
      <form {...form} className={styles.form}>
        {sentTo ? null : (
          <TextInput label="Email" name="email" type="email" inputMode="email" autoComplete="email" error={errors.email} />
        )}
        <FormError key={round} error={failure} />
        <Button type="submit" variant={sentTo ? "secondary" : "accent"} size="l" block state={state}>
          {sentTo ? "Send it again" : "Send the link"}
        </Button>
      </form>
      <BackToSignIn accent={sentTo !== null} />
    </div>
  );
}
