"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { FormError } from "@/components/ui/FormError";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { api } from "@/lib/client/api";
import { resetPasswordInput } from "@/lib/schemas/auth";
import styles from "./auth.module.css";
import { CardMark, useStrike } from "./Stage";
import { useForm } from "./useForm";
import { useLinkToken } from "./useLinkToken";
import { PASSWORD_HINT } from "./words";

export function ResetPassword() {
  const [token, dropToken] = useLinkToken();
  const [done, setDone] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const strike = useStrike();
  const { form, state, errors, failure, round } = useForm({
    schema: resetPasswordInput,
    read: (element) => ({ token, password: new FormData(element).get("password") }),
    send: async (input) => {
      const answer = await api("POST", "/api/auth/reset-password", input);
      if (answer.ok) {
        setDone(true);
        void strike("Done");
        return null;
      }
      // A refused password leaves the link usable. Only a dead link ends here.
      if (answer.error.fields.token) dropToken();
      return answer.error;
    },
  });
  const dead = token === null && !done;
  // The button that was pressed is gone. A link that was dead from the start has not been pressed.
  const answered = done || (dead && round > 0);
  useEffect(() => {
    if (answered) heading.current?.focus();
  }, [answered]);

  if (done || dead) {
    return (
      <div className={styles.page} key={done ? "done" : "dead"}>
        <h1 ref={heading} tabIndex={-1} className="enter-settle">
          {done ? "Your password is changed" : "This link does not work any more"}
        </h1>
        <p className={styles.lead}>
          {done
            ? "You are signed out on every device. Sign in with your new password."
            : "Links work once, for 60 minutes. Ask for a new one."}
        </p>
        <Button href={done ? "/login" : "/forgot-password"} variant="accent" size="l" block>
          {done ? "Sign in" : "Send a new link"}
        </Button>
        <CardMark />
      </div>
    );
  }
  return (
    <div className={styles.page}>
      <h1 className="enter-settle">Choose a new password</h1>
      <form {...form} className={styles.form}>
        <PasswordInput label="New password" name="password" autoComplete="new-password" hint={PASSWORD_HINT} error={errors.password} />
        <FormError key={round} error={failure} />
        <Button type="submit" variant="accent" size="l" block state={state}>
          Save new password
        </Button>
      </form>
    </div>
  );
}
