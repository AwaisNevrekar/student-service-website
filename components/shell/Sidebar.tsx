"use client";

import { Bell, Plus, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { GlidePill } from "@/components/motion/GlidePill";
import { Button } from "@/components/ui/Button";
import { BRAND } from "@/lib/brand";
import { openPanel } from "@/lib/client/panel";
import { AccountMenu } from "./AccountMenu";
import { openAdd } from "./addKind";
import { UnreadCount, useNotifications } from "./notifications";
import { PLACES, placeOf } from "./places";
import styles from "./shell.module.css";

/** From 1024 px: a frosted card over the cloth binding, with the student's library card in its pocket. */
export function Sidebar() {
  const pathname = usePathname();
  const current = placeOf(pathname);
  const { label } = useNotifications();
  return (
    <header className={`${styles.sidebar} glass`}>
      <Link href="/dashboard" className={styles.brand}>
        {BRAND}
      </Link>
      <div className={styles.tools}>
        <button type="button" className={styles.search} aria-keyshortcuts="Control+K Meta+K" onClick={() => openPanel({ panel: "search" })}>
          <Search aria-hidden="true" />
          <span>Search</span>
          <kbd className={styles.key} aria-hidden="true">
            Ctrl K
          </kbd>
        </button>
        <Button variant="primary" block iconStart={<Plus />} onClick={openAdd}>
          Add
        </Button>
      </div>
      <nav aria-label="Main" className={styles.places}>
        <GlidePill active={current?.href ?? null} axis="y" />
        {PLACES.map(({ href, label: name, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            data-glide={href}
            data-place={href}
            aria-current={current?.href === href ? "page" : undefined}
            className={styles.place}
          >
            <Icon aria-hidden="true" />
            <span className={styles.placeName} data-text={name}>
              <span>{name}</span>
            </span>
          </Link>
        ))}
      </nav>
      <div className={styles.lower}>
        <button type="button" className={styles.row} aria-label={label} onClick={() => openPanel({ panel: "notifications" })}>
          <Bell aria-hidden="true" />
          <span className={styles.rowName}>Notifications</span>
          <UnreadCount />
        </button>
        <AccountMenu look="card" />
      </div>
    </header>
  );
}
