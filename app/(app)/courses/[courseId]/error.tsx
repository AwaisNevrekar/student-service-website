"use client";

import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/States";

export default function CourseError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <ErrorState
      title="We could not load this course."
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
