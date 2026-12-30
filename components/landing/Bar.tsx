"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { GlidePill } from "@/components/motion/GlidePill";
import { prefersReducedMotion } from "@/components/motion/media";
import { Button } from "@/components/ui/Button";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { BRAND } from "@/lib/brand";
import styles from "./frame.module.css";
import { PLACES, type PlaceId } from "./places";

const MENU = "site-menu";

/** The place that crosses a line a little above the middle of the screen, or null. */
function useCurrentPlace(home: boolean): PlaceId | null {
  const [place, setPlace] = useState<PlaceId | null>(null);
  useEffect(() => {
    if (!home) return;
    const seen = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          const id = target.id as PlaceId;
          setPlace((now) => (isIntersecting ? id : now === id ? null : now));
        }
      },
      { rootMargin: "-42% 0px -57% 0px" },
    );
    for (const { id } of PLACES) {
      const section = document.getElementById(id);
      if (section) seen.observe(section);
    }
    return () => seen.disconnect();
  }, [home]);
  return home ? place : null;
}

/** Links to a place on this page glide there, and take the focus along. Elsewhere, and without scripts, they are plain links. */
function useGlideToPlace() {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest<HTMLAnchorElement>("a[href*='#']");
      if (!link || link.target || link.pathname !== location.pathname || link.classList.contains("skip-link")) return;
      const target = document.getElementById(link.hash.slice(1));
      if (!target) return;
      event.preventDefault();
      if (location.hash !== link.hash) history.pushState(null, "", link.hash);
      target.focus({ preventScroll: true });
      target.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
}

export type BarProps = { signedIn: boolean };

/** The floating glass bar of the public pages. It stays the same element when the page changes. */
export function Bar({ signedIn }: BarProps) {
  const home = usePathname() === "/";
  const place = useCurrentPlace(home);
  useGlideToPlace();
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  // The menu is the browser's own popover, so it opens, and Escape closes it, without this script too.
  const close = () => menu.current?.hidePopover();
  useEffect(() => {
    if (!open) return;
    const wide = window.matchMedia("(min-width: 64rem)");
    const onChange = () => menu.current?.hidePopover();
    wide.addEventListener("change", onChange);
    return () => wide.removeEventListener("change", onChange);
  }, [open]);

  /** While it is open, Tab goes round between the menu and its button. */
  const onKeyDown = (event: KeyboardEvent) => {
    if (!open || event.key !== "Tab") return;
    const stops = [button.current, ...(menu.current?.querySelectorAll<HTMLElement>("a, button") ?? [])].filter((el) => el !== null);
    const edge = event.shiftKey ? stops[0] : stops[stops.length - 1];
    if (document.activeElement !== edge) return;
    event.preventDefault();
    (event.shiftKey ? stops[stops.length - 1] : stops[0])?.focus();
  };

  const links = PLACES.map(({ id, label }) => ({ id, label, href: `/#${id}` }));

  return (
    <header className={styles.top} onKeyDown={onKeyDown}>
      <div className={`${styles.bar} glass`}>
        <Link href="/" className={styles.brand}>
          {BRAND}
        </Link>
        <nav aria-label="Main" className={styles.nav}>
          <GlidePill active={place} />
          {links.map(({ id, label, href }) => (
            <Link key={id} href={href} data-glide={id} aria-current={place === id ? "location" : undefined} className={styles.tab}>
              {label}
            </Link>
          ))}
        </nav>
        <div className={styles.end}>
          <ThemeToggle className={styles.wideOnly} />
          {signedIn ? (
            <Button href="/dashboard" variant="primary" size="s" prefetch={false} aria-label={`Open ${BRAND}`}>
              Open <span className={styles.name}>{BRAND}</span>
            </Button>
          ) : (
            <>
              <Button href="/login" variant="ghost" size="s" prefetch={false}>
                Sign in
              </Button>
              <Button href="/signup" variant="primary" size="s" prefetch={false} className={styles.wideOnly}>
                Create your account
              </Button>
            </>
          )}
          <button ref={button} type="button" popoverTarget={MENU} aria-label={open ? "Close menu" : "Menu"} className={styles.menuButton}>
            <span className={styles.lines} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div
        ref={menu}
        id={MENU}
        popover="auto"
        className={`${styles.menu} glass`}
        onToggle={(event) => setOpen(event.newState === "open")}
      >
        <nav aria-label="Menu">
          <ul>
            {links.map(({ id, label, href }) => (
              <li key={id}>
                <Link href={href} className={styles.row} onClick={close}>
                  {label}
                </Link>
              </li>
            ))}
            <li className={styles.scripted}>
              <ThemeToggle look="row" className={styles.row} />
            </li>
            {signedIn ? null : (
              <li className={styles.rowButton}>
                <Button href="/signup" variant="primary" size="l" block prefetch={false} onClick={close}>
                  Create your account
                </Button>
              </li>
            )}
          </ul>
        </nav>
      </div>
    </header>
  );
}
