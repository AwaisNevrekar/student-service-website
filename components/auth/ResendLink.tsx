"use client";

import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { api } from "@/lib/client/api";
import { emailInput } from "@/lib/schemas/auth";
import styles from "./auth.module.css";
import { useForm } from "./useForm";
import { keptEmail } from "./visit";

const never = () => () => {};
/** The address typed at sign up in this tab, or "". */
export const useKeptEmail = (): string => useSyncExternalStore(never, keptEmail, () => "");

/** Asks for a new confirmation link, for the signed-in address or a typed one. The same words follow for all. */
export function ResendLink({ account }: { account?: string }) {
  const known = useKeptEmail();
  const [sent, setSent] = useState(false);
  const { form, state, errors, failure, round } = useForm({
    schema: emailInput,
    read: (element) => ({ email: account ?? new FormData(element).get("email") }),
    send: async (input) => {
      const answer = await api("POST", "/api/auth/resend-verification", input);
      setSent(answer.ok);
      return answer.ok ? null : answer.error;
    },
  });
  return (
    <form {...form} className={styles.form}>
      {account === undefined ? (
        // The key fills the field in once the browser has read what it kept.
        <TextInput
          key={known}
          label="Email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          defaultValue={known}
          error={errors.email}
        />
      ) : null}
      <FormError key={round} error={failure} />
      <div className={styles.row}>
        <Button type="submit" state={state}>
          Send a new link
        </Button>
        <p role="status" className={styles.sent}>
          {sent ? "If this address still needs confirming, a new link is on its way. Only the newest link works." : null}
        </p>
      </div>
    </form>
  );
}
