"use client";

import { useEffect, useRef } from "react";

/**
 * The heading of `/courses` and of its archive. Both have one path, so the frame does not see a page change between
 * them: the heading itself takes the focus, because the link that was pressed is gone.
 */
export function ListHeading({ archived }: { archived: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const before = useRef(archived);
  useEffect(() => {
    if (before.current === archived) return;
    before.current = archived;
    heading.current?.focus({ preventScroll: true });
  }, [archived]);
  return (
    // The key makes the other heading settle in again.
    <h1 key={String(archived)} ref={heading} tabIndex={-1} className="enter-settle">
      {archived ? "Archived courses" : "Courses"}
    </h1>
  );
}
