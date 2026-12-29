"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormError } from "@/components/ui/FormError";
import { toast } from "@/components/ui/Toast";
import { useAsyncButton } from "@/components/ui/useAsyncButton";
import { api, type ApiFailure } from "@/lib/client/api";
import { focusHeading } from "@/lib/client/focus";
import { useAfterSave } from "./form";
import { useFormSheet } from "./FormSheet";

export type DeleteButtonProps = {
  /** The route of the record, such as `/api/scores/<id>`. */
  path: string;
  /** The question and what is lost, word for word from docs/ux/COPY.md section 6. */
  title: string;
  text: string;
  /** The toast afterwards. */
  done: string;
  /** Usually `closePanel`. */
  onDone?: () => void;
};

/** Delete, with the question first. It closes the panel and reads the page again. */
export function DeleteButton({ path, title, text, done, onDone }: DeleteButtonProps) {
  const sheet = useFormSheet();
  const afterSave = useAfterSave();
  const remove = useAsyncButton();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<ApiFailure | null>(null);

  const run = async () => {
    setError(null);
    const answer = await api("DELETE", path);
    // Someone deleted it in another tab: the result is what the student asked for.
    if (!answer.ok && answer.error.code !== "not_found") {
      setError(answer.error);
      return false;
    }
    setAsking(false);
    sheet?.release();
    toast({ title: done });
    afterSave(onDone);
    focusHeading(); // the row that opened the panel is about to go
    return true;
  };

  return (
    <>
      <Button variant="danger" iconStart={<Trash2 />} onClick={() => setAsking(true)}>
        Delete
      </Button>
      <Dialog
        open={asking}
        onClose={() => setAsking(false)}
        title={title}
        description={text}
        size="s"
        footer={
          <>
            <Button data-autofocus onClick={() => setAsking(false)}>
              Keep it
            </Button>
            <Button variant="danger" state={remove.state} onClick={() => void remove.run(run)}>
              Delete
            </Button>
          </>
        }
      >
        {error ? <FormError error={error} /> : null}
      </Dialog>
    </>
  );
}
