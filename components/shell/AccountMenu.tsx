"use client";

import { ChevronsUpDown, Keyboard, LogOut, Settings } from "lucide-react";
import Link from "next/link";
import { Popover } from "@/components/ui/Popover";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useAccount } from "@/lib/client/account";
import { openPanel } from "@/lib/client/panel";
import styles from "./shell.module.css";
import { signOut } from "./signOut";

export type AccountMenuProps = {
  /** `card`: the library card in the sidebar. `round`: a small button for a top bar. */
  look: "card" | "round";
  /** During the first setup there is no page to go to yet, so Settings and the shortcuts are left out. */
  setup?: boolean;
};

export function AccountMenu({ look, setup = false }: AccountMenuProps) {
  const { username, email } = useAccount();
  return (
    <Popover
      label="Account menu"
      side={look === "card" ? "top" : "bottom"}
      align={look === "card" ? "start" : "end"}
      trigger={(props) =>
        look === "card" ? (
          <button type="button" {...props} aria-label={`Account menu, ${username}`} className={styles.pocket}>
            {/* Paper in both themes, like the card it is. */}
            <span className={`${styles.libraryCard} mat-card`} data-theme="light">
              <span className={styles.cardName}>{username}</span>
              <ChevronsUpDown aria-hidden="true" />
            </span>
            <span className={`${styles.pocketFront} mat-cloth`} data-theme="dark" />
          </button>
        ) : (
          <button type="button" {...props} aria-label="Account menu" className={styles.initial}>
            <span className="mat-card raise-s" aria-hidden="true">
              {username.slice(0, 1).toUpperCase()}
            </span>
          </button>
        )
      }
    >
      {(close) => (
        <div className={styles.menu}>
          <div className={styles.who}>
            <p className={styles.whoName}>{username}</p>
            <p className={styles.whoEmail}>{email}</p>
          </div>
          {setup ? null : (
            <Link href="/settings" className={styles.menuRow} onClick={close}>
              <Settings aria-hidden="true" />
              Settings
            </Link>
          )}
          <ThemeToggle look="row" />
          {setup ? null : (
            <button
              type="button"
              className={`${styles.menuRow} ${styles.mouseOnly}`}
              onClick={() => {
                close();
                openPanel({ panel: "shortcuts" });
              }}
            >
              <Keyboard aria-hidden="true" />
              Keyboard shortcuts
            </button>
          )}
          <button type="button" className={styles.menuRow} onClick={() => void signOut()}>
            <LogOut aria-hidden="true" />
            Sign out
          </button>
        </div>
      )}
    </Popover>
  );
}
