"use client";

import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/States";
import { TryAgain } from "./TryAgain";

/** A signed-in page that failed, inside the frame, so the navigation still works. The details are in the server log. */
export function PageFailed({ thing, retry }: { thing: string; retry: () => void }) {
  return (
    <Card raise="m" pad="none" stack className="enter-rise enter-1">
      <ErrorState level={1} title={`We could not load ${thing}.`} actions={<TryAgain retry={retry} />}>
        <p>Check your connection and try again.</p>
      </ErrorState>
    </Card>
  );
}
