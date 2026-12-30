"use client";

import { useRouter } from "next/navigation";
import { TextInput } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Button } from "@/components/ui/Button";
import { MIN_AGE } from "@/lib/brand";
import { api } from "@/lib/client/api";
import { signupInput } from "@/lib/schemas/auth";
import styles from "./auth.module.css";
import { NewTabLink } from "./links";
import { useForm } from "./useForm";
import { announceSignup, keepEmail, leaving } from "./visit";
import { PASSWORD_HINT } from "./words";

/** Whatever the server finds, the answer and the next page are the same. Nothing here may hint at the difference. */
export function SignupForm() {
  const router = useRouter();
  const { form, state, errors, failure, round } = useForm({
    schema: signupInput,
    send: async (input) => {
      const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
      const answer = await api("POST", "/api/auth/signup", { ...input, timezone: timeZone });
      if (!answer.ok) return answer.error;
      keepEmail(input.email);
      announceSignup();
      router.push("/check-email");
      return leaving();
    },
  });
  return (
    <form {...form} className={styles.form} data-form="long">
      <TextInput
        label="Username"
        name="username"
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        hint="3 to 24 characters. If someone already uses it, we add four numbers and tell you by email."
        error={errors.username}
      />
      <TextInput
        label="Email"
        name="email"
        type="email"
        inputMode="email"
        autoComplete="email"
        hint="We will send you a link to confirm it."
        error={errors.email}
      />
      <PasswordInput label="Password" name="password" autoComplete="new-password" hint={PASSWORD_HINT} error={errors.password} />
      <p id="agree" className={styles.agree}>
        By creating an account you confirm that you are {MIN_AGE} or older and accept the <NewTabLink href="/terms">terms</NewTabLink>.
      </p>
      <FormError key={round} error={failure} />
      <Button type="submit" variant="accent" size="l" block state={state} aria-describedby="agree">
        Create your account
      </Button>
    </form>
  );
}
