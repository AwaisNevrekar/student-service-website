"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { GlidePill } from "@/components/motion/GlidePill";
import { openAdd } from "./addKind";
import { PLACES, placeOf, type Place } from "./places";
import styles from "./shell.module.css";

/** An on-screen keyboard takes far more than any browser bar that slides away. */
const KEYBOARD_PX = 140;

/** Below 1024 px: the four places with Add between them. It steps aside while the on-screen keyboard is open. */
export function TabBar() {
  const current = placeOf(usePathname());
  const bar = useRef<HTMLElement>(null);

  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const check = () =>
      bar.current?.toggleAttribute("data-away", window.innerHeight - view.height * view.scale > KEYBOARD_PX);
    view.addEventListener("resize", check);
    return () => view.removeEventListener("resize", check);
  }, []);

  const tab = ({ href, label, icon: Icon }: Place) => (
    <Link key={href} href={href} data-place={href} aria-current={current?.href === href ? "page" : undefined} className={styles.tab}>
      <span className={styles.slot} data-glide={href}>
        <Icon aria-hidden="true" />
        <span className={styles.tabName}>{label}</span>
      </span>
    </Link>
  );

  return (
    <nav ref={bar} aria-label="Main" className={`${styles.tabBar} ${styles.narrow} glass`}>
      <GlidePill active={current?.href ?? null} />
      {PLACES.slice(0, 2).map(tab)}
      <button type="button" className={styles.tab} onClick={openAdd}>
        <span className={styles.add}>
          <Plus aria-hidden="true" />
        </span>
        <span className={styles.addName}>Add</span>
      </button>
      {PLACES.slice(2).map(tab)}
    </nav>
  );
}
