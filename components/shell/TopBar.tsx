"use client";

import { Bell, Search } from "lucide-react";
import { usePathname } from "next/navigation";
import { IconButton } from "@/components/ui/Button";
import { openPanel } from "@/lib/client/panel";
import { AccountMenu } from "./AccountMenu";
import { UnreadCount, useNotifications } from "./notifications";
import { pageName } from "./places";
import styles from "./shell.module.css";

/** Below 1024 px: the page name, search, notifications and the account. */
export function TopBar() {
  const name = pageName(usePathname());
  const { label } = useNotifications();
  return (
    <header className={`${styles.topBar} ${styles.narrow} glass`}>
      <p key={name} className={styles.pageName}>
        {name}
      </p>
      <IconButton label="Search" onClick={() => openPanel({ panel: "search" })}>
        <Search aria-hidden="true" />
      </IconButton>
      <span className={styles.bell}>
        <IconButton label={label} onClick={() => openPanel({ panel: "notifications" })}>
          <Bell aria-hidden="true" />
        </IconButton>
        <UnreadCount />
      </span>
      <AccountMenu look="round" />
    </header>
  );
}
