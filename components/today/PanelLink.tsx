"use client";

import type { MouseEvent, ReactNode } from "react";
import { openPanel } from "@/lib/client/panel";

export type PanelLinkProps = {
  /** `event` or `activity`: the panel that lives in the address of this page. */
  panel: "event" | "activity";
  id: string;
  onOpen?: () => void;
  /** The `id` of what tells it from others with the same name. */
  describedBy?: string;
  className?: string;
  children: ReactNode;
};

/** A real link, so it opens in a new tab too. A plain press opens the panel here, without asking the server again. */
export function PanelLink({ panel, id, onOpen, describedBy, className, children }: PanelLinkProps) {
  const onClick = (event: MouseEvent) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onOpen?.();
    openPanel({ [panel]: id });
  };
  return (
    <a href={`?${panel}=${id}`} aria-describedby={describedBy} className={className} onClick={onClick}>
      {children}
    </a>
  );
}
