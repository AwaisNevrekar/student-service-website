"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { api, type ApiFailure } from "@/lib/client/api";
import type { UpdateAccountInput } from "@/lib/schemas/account";

export type Note = { n: number; failed: boolean } | null;
type Name = keyof UpdateAccountInput;

/** Its own words where they help (offline, too many tries), otherwise the general ones. */
const wordsOf = (error: ApiFailure): string =>
  Object.values(error.fields)[0] ??
  (error.code === "rate_limited" || error.code === "offline" ? error.message : "We could not save that. Try again.");

/**
 * One setting that saves as soon as it changes. Changes made while one is being saved wait, and only the last of
 * them is sent, so quick presses can never end in the wrong order. A failure brings the saved value back.
 */
export function useSetting<K extends Name>(name: K, start: NonNullable<UpdateAccountInput[K]>) {
  type Value = NonNullable<UpdateAccountInput[K]>;
  const router = useRouter();
  const [value, setValue] = useState<Value>(start);
  const [note, setNote] = useState<Note>(null);
  const [error, setError] = useState<string>();
  const saved = useRef<Value>(start);
  const waiting = useRef<{ value: Value } | null>(null);
  const busy = useRef(false);

  const tell = (failed: boolean) => setNote((last) => ({ n: (last?.n ?? 0) + 1, failed }));

  const save = async (next: Value): Promise<void> => {
    setValue(next);
    setError(undefined);
    setNote(null);
    waiting.current = { value: next };
    if (busy.current) return;
    busy.current = true;
    while (waiting.current) {
      const sending: Value = waiting.current.value;
      waiting.current = null;
      const answer = await api("PATCH", "/api/account", { [name]: sending });
      if (answer.ok) {
        saved.current = sending;
        if (!waiting.current) {
          tell(false);
          router.refresh();
        }
      } else {
        waiting.current = null;
        setValue(saved.current);
        setError(wordsOf(answer.error));
        tell(true);
      }
    }
    busy.current = false;
  };

  return { value, setValue, save, saved, note, error, setError };
}
