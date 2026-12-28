"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { z } from "zod";
import { useAsyncButton } from "@/components/ui/useAsyncButton";
import { warmUp, type ApiFailure } from "@/lib/client/api";
import type { FieldErrors } from "@/lib/http/errors";

export interface FormOptions<S extends z.ZodType> {
  /** The same schema the route uses. */
  schema: S;
  /** What was typed, when the names of the inputs are not enough. The default is every input by its name. */
  read?: (form: HTMLFormElement) => unknown;
  /** Sends it. Return the failure, or null when it worked. */
  send: (input: z.output<S>, form: HTMLFormElement) => Promise<ApiFailure | null>;
}

const typed = (form: HTMLFormElement): unknown => Object.fromEntries(new FormData(form));

/** The first message of each field, as the server does it. */
function problems(schema: z.ZodType, value: unknown): FieldErrors {
  const result = schema.safeParse(value);
  const fields: FieldErrors = {};
  for (const issue of result.error?.issues ?? []) fields[issue.path.join(".")] ??= issue.message;
  return fields;
}

/**
 * A form that is checked on the first try to save, and while typing after that. Inputs keep their own text (use
 * `name` and `defaultValue`), so nothing typed is ever lost to an error, or to a slow start of the page.
 */
export function useForm<S extends z.ZodType>({ schema, read = typed, send }: FormOptions<S>) {
  const ref = useRef<HTMLFormElement>(null);
  const tried = useRef(false);
  /** What the server refused, until that field is changed. */
  const refused = useRef<FieldErrors>({});
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  /** Counts failed tries, so the same message is announced and shown anew. */
  const [round, setRound] = useState(0);
  const { state, run } = useAsyncButton();

  useEffect(warmUp, []);
  useEffect(() => {
    if (round > 0) ref.current?.querySelector<HTMLElement>("[aria-invalid=true], button[data-invalid]")?.focus();
  }, [round]);

  const fail = (fields: FieldErrors, error: ApiFailure | null): false => {
    setErrors(fields);
    setFailure(error);
    setRound((n) => n + 1);
    return false;
  };

  const submit = (): Promise<boolean> =>
    run(async () => {
      const form = ref.current;
      if (!form) return false;
      tried.current = true;
      refused.current = {};
      const value = read(form);
      const input = schema.safeParse(value);
      if (!input.success) return fail(problems(schema, value), null);
      const error = await send(input.data, form);
      if (error?.code === "aborted") return false;
      if (error) {
        refused.current = error.fields;
        return fail(error.fields, error);
      }
      tried.current = false;
      setErrors({});
      setFailure(null);
      return true;
    });

  /** Checks again after a change. `name` is the field that changed, so its refusal no longer counts. */
  const recheck = (name?: string): void => {
    if (name) delete refused.current[name];
    if (tried.current && ref.current) setErrors({ ...problems(schema, read(ref.current)), ...refused.current });
  };

  return {
    state,
    errors,
    submit,
    recheck,
    /** Spread on `<form>`. `method` keeps a press before the page has started out of the address bar. */
    form: {
      ref,
      method: "post",
      noValidate: true,
      onSubmit: (event: FormEvent) => {
        event.preventDefault();
        void submit();
      },
      onInput: (event: FormEvent<HTMLFormElement>) => recheck((event.target as HTMLInputElement).name),
    },
    /** `<FormError key={round} error={failure} />` above the button. A new key announces the same words again. */
    failure,
    round,
  };
}
