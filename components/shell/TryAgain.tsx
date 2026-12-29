"use client";

import { RotateCw } from "lucide-react";
import { useEffect, useRef, useTransition } from "react";
import { Button, type ButtonSize } from "@/components/ui/Button";
import { focusHeading } from "@/lib/client/focus";

/** `Try again` on a page that failed. It goes away with the error, so the focus waits on the page, then goes to its heading. */
export function TryAgain({ retry, size }: { retry: () => void; size?: ButtonSize }) {
  const pressed = useRef(false);
  const [trying, start] = useTransition();
  useEffect(
    () => () => {
      if (pressed.current) focusHeading();
    },
    [],
  );
  return (
    <Button
      variant="accent"
      size={size}
      iconStart={<RotateCw />}
      state={trying ? "loading" : "idle"}
      onClick={() => {
        pressed.current = true;
        document.getElementById("main")?.focus({ preventScroll: true });
        start(retry);
      }}
    >
      Try again
    </Button>
  );
}
