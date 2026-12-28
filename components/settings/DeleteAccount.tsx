"use client";

import { useEffect, useId, useState } from "react";
import { useForm } from "@/components/auth/useForm";
import { leaveTo } from "@/components/auth/visit";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormError } from "@/components/ui/FormError";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { api } from "@/lib/client/api";
import { deleteAccountInput } from "@/lib/schemas/account";

const goHome = () => void leaveTo("/");

/** From now on every question to the server is answered with "sign in", and that would take the last page away. */
function askNothingMore(): void {
  addEventListener("visibilitychange", (event) => event.stopImmediatePropagation(), { capture: true });
}

/** The button, the question, and the last page the student sees. Nothing is refreshed: that would jump to /login. */
export function DeleteAccount() {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [gone, setGone] = useState(false);
  const { form, state, errors, failure, round } = useForm({
    schema: deleteAccountInput,
    send: async (input) => {
      const answer = await api("DELETE", "/api/account", input);
      if (!answer.ok) return answer.error;
      askNothingMore();
      setGone(true);
      return null;
    },
  });
  useEffect(() => {
    if (gone) document.getElementById(`${id}-home`)?.focus();
  }, [gone, id]);

  return (
    <>
      <Button variant="danger" onClick={() => setOpen(true)}>
        Delete my account
      </Button>
      <Dialog
        open={open}
        onClose={gone ? goHome : () => setOpen(false)}
        title={gone ? "Your account is deleted" : "Delete your account?"}
        footer={
          gone ? (
            <Button key="home" id={`${id}-home`} variant="accent" onClick={goHome}>
              Go to the home page
            </Button>
          ) : (
            <>
              <Button key="keep" onClick={() => setOpen(false)} data-autofocus>
                Keep my account
              </Button>
              <Button key="delete" type="submit" form={id} variant="danger" state={state}>
                Delete my account
              </Button>
            </>
          )
        }
      >
        {gone ? (
          <p role="status">Everything in it is gone. You can close this page.</p>
        ) : (
          <form {...form} id={id} className="grid gap-4">
            <p>
              This deletes your courses, grades, attendance, calendar and activities, and your account. It happens at once. You
              cannot undo it.
            </p>
            <p>Need a copy? Download your calendar file and export your activities first.</p>
            <PasswordInput label="Current password" name="password" autoComplete="current-password" error={errors.password} />
            <FormError key={round} error={failure} />
          </form>
        )}
      </Dialog>
    </>
  );
}
