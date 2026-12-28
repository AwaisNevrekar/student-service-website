"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAddress } from "@/lib/client/address";
import { closePanel, openPanel } from "@/lib/client/panel";
import { markKeyboard, somethingIsOpen, useSingleKeys } from "@/lib/client/shortcuts";
import { isAddKind, openAdd } from "./addKind";
import { PLACES } from "./places";

// Each panel is a file of its own, so none of them is part of the first page load.
const loadAdd = () => import("./AddPanel");
const loadSearch = () => import("./SearchPanel");
const AddPanel = dynamic(() => loadAdd().then((file) => file.AddPanel), { ssr: false });
const SearchPanel = dynamic(() => loadSearch().then((file) => file.SearchPanel), { ssr: false });
const NotificationsPanel = dynamic(() => import("./NotificationsPanel").then((file) => file.NotificationsPanel), { ssr: false });
const ShortcutsPanel = dynamic(() => import("./ShortcutsPanel").then((file) => file.ShortcutsPanel), { ssr: false });

/** Presses the link itself, so the marker leaves at once, and lands without the glide: a key does not animate. */
function goTo(href: string): void {
  const link = [...document.querySelectorAll<HTMLAnchorElement>(`[data-place="${href}"]`)].find((one) => one.offsetParent !== null);
  link?.click();
  for (const piece of document.querySelectorAll(".glide-piece")) for (const moving of piece.getAnimations()) moving.finish();
}

/** The panels every page can open. Which one is open is in the URL, `?add=` or `?panel=`, one at a time. */
export function Panels() {
  const params = useAddress();
  const pathname = usePathname();
  const add = params.get("add");
  const panel = params.get("panel");
  const open = {
    add: isAddKind(add),
    search: panel === "search",
    notifications: panel === "notifications",
    shortcuts: panel === "shortcuts",
  };

  // Once opened, a panel stays, so that it can also be seen closing.
  const [used, setUsed] = useState(open);
  if ((Object.keys(open) as (keyof typeof open)[]).some((name) => open[name] && !used[name])) {
    setUsed({
      add: used.add || open.add,
      search: used.search || open.search,
      notifications: used.notifications || open.notifications,
      shortcuts: used.shortcuts || open.shortcuts,
    });
  }

  // The two that matter most are fetched when the page has nothing else to do, so the first press is instant.
  useEffect(() => {
    const load = () => {
      void loadAdd();
      void loadSearch();
    };
    if (!("requestIdleCallback" in window)) {
      const timer = setTimeout(load, 2000);
      return () => clearTimeout(timer);
    }
    const idle = requestIdleCallback(load, { timeout: 4000 });
    return () => cancelIdleCallback(idle);
  }, []);

  useSingleKeys({
    "/": () => openPanel({ panel: "search" }),
    n: openAdd,
    "?": () => openPanel({ panel: "shortcuts" }),
    ...Object.fromEntries(PLACES.map(({ href }, i) => [String(i + 1), () => goTo(href)])),
  });

  const searching = open.search;
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      event.preventDefault(); // the browser's own search
      if (event.repeat) return;
      if (searching) closePanel();
      else if (!somethingIsOpen()) {
        markKeyboard();
        openPanel({ panel: "search" });
      }
    };
    addEventListener("keydown", onKeyDown);
    return () => removeEventListener("keydown", onKeyDown);
  }, [searching]);

  useReturnFocus(Object.values(open).some(Boolean), pathname);

  return (
    <>
      {used.add ? <AddPanel open={open.add} kind={isAddKind(add) ? add : null} /> : null}
      {used.search ? <SearchPanel open={open.search} /> : null}
      {used.notifications ? <NotificationsPanel open={open.notifications} /> : null}
      {used.shortcuts ? <ShortcutsPanel open={open.shortcuts} /> : null}
    </>
  );
}

/**
 * A dialog gives the focus back by itself, except when it was opened from another panel that is gone by then. In
 * that case it goes to what opened the first one, or to the heading of the page.
 */
function useReturnFocus(anyOpen: boolean, pathname: string): void {
  const opener = useRef<Element | null>(null);
  useEffect(() => {
    if (!anyOpen) return;
    const at = document.activeElement;
    // The panel's own code may have moved the focus already.
    opener.current = at?.closest("dialog") ? opener.current : at;
    const from = pathname;
    return () => {
      const back = opener.current;
      setTimeout(() => {
        const lost = document.activeElement === null || document.activeElement === document.body;
        if (!lost || location.pathname !== from || somethingIsOpen()) return;
        const heading = document.querySelector<HTMLElement>("#main h1");
        if (back instanceof HTMLElement && back !== document.body && back.isConnected) back.focus({ preventScroll: true });
        else if (heading) {
          heading.tabIndex = -1;
          heading.focus({ preventScroll: true });
        }
      }, 300);
    };
  }, [anyOpen, pathname]);
}
