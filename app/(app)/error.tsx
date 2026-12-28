"use client";

import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/States";

/** A page that failed, inside the frame, so the navigation still works. The details are in the server log. */
export default function PageError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <ErrorState
      title="We could not load this page."
      actions={
        <Button variant="accent" iconStart={<RotateCw />} onClick={() => retry()}>
          Try again
        </Button>
      }
    >
      <p>Check your connection and try again.</p>
    </ErrorState>
  );
}
