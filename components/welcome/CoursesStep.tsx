"use client";

import { Plus } from "lucide-react";
import { useImperativeHandle, type Ref } from "react";
import { useForm } from "@/components/auth/useForm";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { useAccount } from "@/lib/client/account";
import { api } from "@/lib/client/api";
import type { Course } from "@/lib/data/courses";
import { courseInput } from "@/lib/schemas/courses";
import type { AddedCourse, StepHandle } from "./types";
import styles from "./welcome.module.css";

const nameOnly = courseInput.pick({ name: true });

export function CoursesStep({ ref, onAdded }: { ref: Ref<StepHandle>; onAdded: (course: AddedCourse) => void }) {
  const { username } = useAccount();
  const field = (form: HTMLFormElement) => form.elements.namedItem("name") as HTMLInputElement;
  const { form, state, errors, failure, round, submit } = useForm({
    schema: nameOnly,
    send: async ({ name }, element) => {
      const input = field(element);
      // Empty at once, so the next name can be typed while this one is being saved.
      input.value = "";
      input.focus();
      const answer = await api<Course>("POST", "/api/courses", { name }, { stay: true });
      if (!answer.ok) {
        if (input.value === "") input.value = name;
        return answer.error;
      }
      const { id, pattern } = answer.data;
      onAdded({ id, name: answer.data.name, pattern, times: [] });
      return null;
    },
  });
  useImperativeHandle(ref, () => ({
    saveTyped: async () => {
      const element = form.ref.current;
      return !element || field(element).value.trim() === "" || submit();
    },
  }));

  return (
    <>
      <h1 id="step-title" tabIndex={-1} aria-describedby="step-count">
        Welcome, {username}
      </h1>
      <div className={styles.words}>
        <p>Which courses are you taking? Names are enough for now.</p>
        <p className={styles.small}>
          Your username is <strong>{username}</strong>. You can sign in with it or with your email.
        </p>
      </div>
      <form {...form} className={styles.form}>
        <div className={styles.addRow}>
          <TextInput label="Course name" name="name" autoComplete="off" enterKeyHint="done" error={errors.name} />
          <Button type="submit" variant="primary" iconStart={<Plus />} state={state}>
            Add
          </Button>
        </div>
        <FormError key={round} error={failure} />
      </form>
    </>
  );
}
