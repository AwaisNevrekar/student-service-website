"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/Toast";
import { BRAND } from "@/lib/brand";
import { AccountMenu } from "./AccountMenu";
import { FocusOnArrival } from "./FocusOnArrival";
import { NotificationsProvider } from "./notifications";
import { Panels } from "./Panels";
import styles from "./shell.module.css";
import { Sidebar } from "./Sidebar";
import { TabBar } from "./TabBar";
import { TopBar } from "./TopBar";

/**
 * Everything around a signed-in page. One element for all of them, so the navigation never reloads and its
 * marker can glide. `/welcome` gets the reduced frame: the brand and the account button.
 */
export function Shell({ children }: { children: ReactNode }) {
  const setup = usePathname() === "/welcome";
  return (
    <NotificationsProvider active={!setup}>
      <div className={styles.frame} data-setup={setup ? "" : undefined}>
        <div className={styles.binding} data-theme="dark" aria-hidden="true" />
        {setup ? (
          <header className={`${styles.topBar} ${styles.setupBar} glass`}>
            <p className={styles.brand}>{BRAND}</p>
            <AccountMenu look="round" setup />
          </header>
        ) : (
          <>
            <Sidebar />
            <TopBar />
          </>
        )}
        <main id="main" tabIndex={-1} className={styles.main}>
          {children}
        </main>
        <Toaster />
        {setup ? null : <TabBar />}
      </div>
      {setup ? null : <Panels />}
      <FocusOnArrival />
    </NotificationsProvider>
  );
}
