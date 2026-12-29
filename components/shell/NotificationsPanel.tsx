"use client";

import { Bell, BellRing, TriangleAlert, UserCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Dialog";
import { EmptyState, ErrorState, Loading, Skeleton } from "@/components/ui/States";
import { StatusTag } from "@/components/ui/Status";
import { toast } from "@/components/ui/Toast";
import { useAsyncButton } from "@/components/ui/useAsyncButton";
import { useAccount } from "@/lib/client/account";
import { focusPanelTitle } from "@/lib/client/focus";
import { closePanel } from "@/lib/client/panel";
import type { Notification } from "@/lib/data/notifications";
import { formatDay, formatTime, localDate, relativeDayLabel } from "@/lib/logic";
import { useNotifications } from "./notifications";
import styles from "./panels.module.css";
import shell from "./shell.module.css";

const LATEST = 30;

/** "Today, 14:05", "Yesterday, 09:00", then the date. */
function arrived(iso: string, now: Date, timeZone: string): string {
  const at = new Date(iso);
  const day = relativeDayLabel(at, now, timeZone);
  const words = day === "Today" || day === "Yesterday" ? day : formatDay(at, timeZone, localDate(now, timeZone));
  return `${words}, ${formatTime(at, timeZone)}`;
}

export function NotificationsPanel({ open }: { open: boolean }) {
  const router = useRouter();
  const { timezone } = useAccount();
  const { list, unread, error, refresh, markRead } = useNotifications();
  const readAll = useAsyncButton();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!open) return;
    void refresh().then(() => setNow(new Date()));
  }, [open, refresh]);

  const press = (item: Notification) => {
    if (item.readAt === null) void markRead({ ids: [item.id] });
    // The page takes the place of the panel's step, so Back goes to where the student was.
    // Only a page of this site: "//" would be another one.
    if (item.href && /^\/(?!\/)/.test(item.href)) router.replace(item.href);
  };
  const all = async () => {
    const saved = await markRead({ all: true });
    if (!saved) toast({ title: "We could not save that. Try again.", tone: "problem" });
    return saved;
  };

  return (
    <Sheet
      open={open}
      onClose={closePanel}
      title="Notifications"
      className={shell.instant}
      footer={
        unread > 0 ? (
          <Button
            variant="accent"
            state={readAll.state}
            onClick={(event) => {
              focusPanelTitle(event.currentTarget); // the button goes away with the last unread one
              void readAll.run(all);
            }}
          >
            Mark all as read
          </Button>
        ) : undefined
      }
    >
      {list === null ? (
        error ? (
          <ErrorState title="We could not load your notifications." actions={<Button onClick={() => void refresh()}>Try again</Button>} />
        ) : (
          <Loading label="Loading notifications" className={styles.waiting}>
            {[0, 1, 2].map((n) => (
              <div key={n} className={styles.waitingRow}>
                <Skeleton shape="round" className="size-9" />
                <div className="grid flex-1 gap-2">
                  <Skeleton className="w-2/3" />
                  <Skeleton className="w-full" />
                </div>
              </div>
            ))}
          </Loading>
        )
      ) : list.length === 0 ? (
        <EmptyState title="No notifications yet." icon={<Bell />}>
          <p>Reminders for your deadlines will show here.</p>
        </EmptyState>
      ) : (
        <>
          <ul className={styles.list}>
            {list.map((item) => {
              const Icon = item.kind === "attendance" ? UserCheck : BellRing;
              return (
                <li key={item.id}>
                  <button type="button" className={styles.note} data-new={item.readAt === null ? "" : undefined} onClick={() => press(item)}>
                    <span className={styles.noteIcon} aria-hidden="true">
                      <Icon />
                    </span>
                    <span className={styles.noteText}>
                      <span className={styles.noteTitle}>{item.title}</span>
                      <span className={styles.noteBody}>{item.body}</span>
                      <time dateTime={item.createdAt} className={styles.noteTime}>
                        {arrived(item.createdAt, now, timezone)}
                      </time>
                    </span>
                    {item.readAt === null ? (
                      <StatusTag tone="strong" icon={null}>
                        New
                      </StatusTag>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
          {list.length === LATEST ? <p className={styles.last}>These are your latest 30 notifications.</p> : null}
          {error ? (
            <p role="alert" className={styles.last}>
              <TriangleAlert aria-hidden="true" /> We could not load your notifications.{" "}
              <button type="button" className="link" onClick={() => void refresh()}>
                Try again
              </button>
            </p>
          ) : null}
        </>
      )}
    </Sheet>
  );
}
