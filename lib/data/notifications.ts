import "server-only";
import { and, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { notifications } from "@/db/schema";
import { db } from "@/lib/db";
import type { ReadNotifications } from "@/lib/schemas/events";

const LATEST = 30;

export interface Notification {
  id: string;
  kind: (typeof notifications.$inferSelect)["kind"];
  title: string;
  body: string;
  /** A path inside the app. What it points at may have been deleted since. */
  href: string | null;
  /** ISO 8601, or null while unread. */
  readAt: string | null;
  createdAt: string;
}

export interface NotificationList {
  /** The latest 30, newest first. */
  notifications: Notification[];
  /** Every unread one, also those older than the latest 30. */
  unread: number;
}

export async function listNotifications(userId: string): Promise<NotificationList> {
  const [rows, unread] = await Promise.all([
    db()
      .select({
        id: notifications.id,
        kind: notifications.kind,
        title: notifications.title,
        body: notifications.body,
        href: notifications.href,
        readAt: notifications.readAt,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(LATEST),
    countUnread(userId),
  ]);
  return {
    notifications: rows.map((row) => ({
      ...row,
      readAt: row.readAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    })),
    unread,
  };
}

/** Ids that are unknown, already read or someone else's change nothing, and the answer does not say which. */
export async function markRead(userId: string, which: ReadNotifications): Promise<{ unread: number }> {
  await db()
    .update(notifications)
    .set({ readAt: sql`now()` })
    .where(
      and(
        eq(notifications.userId, userId),
        isNull(notifications.readAt),
        "ids" in which ? inArray(notifications.id, which.ids) : undefined,
      ),
    );
  return { unread: await countUnread(userId) };
}

async function countUnread(userId: string): Promise<number> {
  const [row] = await db()
    .select({ total: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  return row?.total ?? 0;
}
