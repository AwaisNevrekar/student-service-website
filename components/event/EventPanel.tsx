"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useAddress } from "@/lib/client/address";

const load = () => import("./EventSheet");
const EventSheet = dynamic(() => load().then((file) => file.EventSheet), { ssr: false });

/** An address that no event can have is ignored (docs/ux/NAVIGATION.md section 9). */
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * One assignment, exam, event or one-off class, to read, change, mark as done or delete. Place it once on a page;
 * `?event=<id>` opens it: `openPanel({ event: id })`. It reads the page again after a change.
 */
export function EventPanel() {
  const wanted = useAddress().get("event");
  const id = wanted !== null && ID.test(wanted) ? wanted : null;

  // Once opened it stays, so that it can also be seen closing.
  const [used, setUsed] = useState(id !== null);
  if (id !== null && !used) setUsed(true);

  // The sheet and its form are fetched while the page has nothing else to do, so the first press is instant.
  useEffect(() => {
    const early = () => void load().then((file) => file.loadForm());
    if (!("requestIdleCallback" in window)) {
      const timer = setTimeout(early, 2000);
      return () => clearTimeout(timer);
    }
    const idle = requestIdleCallback(early, { timeout: 4000 });
    return () => cancelIdleCallback(idle);
  }, []);

  return used ? <EventSheet id={id} /> : null;
}
