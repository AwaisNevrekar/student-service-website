"use client";

import { useForm } from "@/components/auth/useForm";
import { PASSWORD_HINT } from "@/components/auth/words";
import { Button } from "@/components/ui/Button";
import { FormError } from "@/components/ui/FormError";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { toast } from "@/components/ui/Toast";
import { useAccount } from "@/lib/client/account";
import { api } from "@/lib/client/api";
import { changePasswordInput } from "@/lib/schemas/account";
import styles from "./settings.module.css";

export function PasswordForm() {
  const { username } = useAccount();
  const { form, state, errors, failure, round } = useForm({
    schema: changePasswordInput,
    read: (element) => {
      const values = new FormData(element);
      return { currentPassword: values.get("currentPassword"), newPassword: values.get("newPassword") };
    },
    send: async (input, element) => {
      const answer = await api("POST", "/api/account/password", input, { stay: true });
      if (!answer.ok) return answer.error;
      element.reset();
      toast({ title: "Password changed. Your other devices are signed out." });
      return null;
    },
  });
  return (
    <form {...form} className={styles.form}>
      {/* For the password manager, so it changes the right entry. */}
      <input type="text" name="username" autoComplete="username" defaultValue={username} hidden readOnly />
      <PasswordInput
        label="Current password"
        name="currentPassword"
        autoComplete="current-password"
        error={errors.currentPassword}
      />
      <PasswordInput
        label="New password"
        name="newPassword"
        autoComplete="new-password"
        hint={PASSWORD_HINT}
        error={errors.newPassword}
      />
      <FormError key={round} error={failure} />
      <div className={styles.formEnd}>
        <Button type="submit" variant="accent" state={state}>
          Save new password
        </Button>
      </div>
    </form>
  );
}
