"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, type ApiFailure } from "@/lib/client/api";
import type { Notification, NotificationList } from "@/lib/data/notifications";
import styles from "./shell.module.css";

interface State {
  /** Null until the first answer. Newest first, at most 30. */
  list: Notification[] | null;
  unread: number;
  error: ApiFailure | null;
}

export interface Notifications extends State {
  /** The words of the bell button. */
  label: string;
  refresh: () => Promise<void>;
  /** Some of them, or every one. Shows at once and goes back when it could not be saved. */
  markRead: (which: { ids: string[] } | { all: true }) => Promise<boolean>;
}

const Context = createContext<Notifications | null>(null);

export function useNotifications(): Notifications {
  const value = useContext(Context);
  if (!value) throw new Error("useNotifications() needs the shell around it");
  return value;
}

/** Loads with the page, and again whenever the tab becomes visible. The panel asks once more when it opens. */
export function NotificationsProvider({ active, children }: { active: boolean; children: ReactNode }) {
  const [state, setState] = useState<State>({ list: null, unread: 0, error: null });

  const refresh = useCallback(async () => {
    const answer = await api<NotificationList>("GET", "/api/notifications");
    // An older list stays: it is still worth more than an error.
    setState((old) =>
      answer.ok ? { list: answer.data.notifications, unread: answer.data.unread, error: null } : { ...old, error: answer.error },
    );
  }, []);

  const markRead = useCallback<Notifications["markRead"]>(
    async (which) => {
      const now = new Date().toISOString();
      const chosen = (item: Notification) => item.readAt === null && ("all" in which || which.ids.includes(item.id));
      setState((old) => ({
        ...old,
        unread: "all" in which ? 0 : Math.max(0, old.unread - (old.list ?? []).filter(chosen).length),
        list: old.list?.map((item) => (chosen(item) ? { ...item, readAt: now } : item)) ?? null,
      }));
      const answer = await api<{ unread: number }>("POST", "/api/notifications/read", which);
      if (answer.ok) setState((old) => ({ ...old, unread: answer.data.unread }));
      else await refresh();
      return answer.ok;
    },
    [refresh],
  );

  useEffect(() => {
    if (!active) return;
    const load = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    load();
    document.addEventListener("visibilitychange", load);
    return () => document.removeEventListener("visibilitychange", load);
  }, [active, refresh]);

  const { unread } = state;
  const value = useMemo<Notifications>(
    () => ({ ...state, label: unread > 0 ? `Notifications, ${unread} unread` : "Notifications", refresh, markRead }),
    [markRead, refresh, state, unread],
  );
  return <Context value={value}>{children}</Context>;
}

/** The number on the bell. Hidden from screen readers, because the button's own label says it. */
export function UnreadCount() {
  const { unread } = useNotifications();
  if (unread === 0) return null;
  return (
    <span key={unread} className={styles.count} aria-hidden="true">
      {unread > 9 ? "9+" : unread}
    </span>
  );
}
