"use client";

import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { api } from "@/lib/client/api";
import { loginInput, type NextPage } from "@/lib/schemas/auth";
import styles from "./auth.module.css";
import { useForm } from "./useForm";
import { emptyPassword, leaveTo } from "./visit";

export function LoginForm() {
  const { form, state, errors, failure, round } = useForm({
    schema: loginInput,
    send: async (input, element) => {
      const answer = await api<{ next: NextPage }>("POST", "/api/auth/login", input);
      if (answer.ok) return leaveTo(answer.data.next);
      const { error } = answer;
      if (error.code === "invalid_credentials") emptyPassword(element);
      if (error.code === "rate_limited") return { ...error, message: `${error.message} You can also reset your password.` };
      return error;
    },
  });
  return (
    <form {...form} className={styles.form}>
      <TextInput
        label="Username or email"
        name="identifier"
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        error={errors.identifier}
      />
      <PasswordInput label="Password" name="password" autoComplete="current-password" error={errors.password} />
      <FormError key={round} error={failure} />
      <Button type="submit" variant="accent" size="l" block state={state}>
        Sign in
      </Button>
    </form>
  );
}
