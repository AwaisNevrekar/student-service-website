import "server-only";
import { and, count, desc, eq, inArray, sql } from "drizzle-orm";
import { activities, users } from "@/db/schema";
import { db } from "@/lib/db";
import { ApiError } from "@/lib/http/errors";
import type { ActivityCategory } from "@/lib/logic/activityText";
import { activityDatesProblem, type ActivityPatch, type NewActivity } from "@/lib/schemas/activities";

const MAX_ACTIVITIES = 1000;

/** The same shape from these functions and from the API. Ready for `structureActivities()`. */
export interface Activity {
  id: string;
  category: ActivityCategory;
  title: string;
  organisation: string;
  /** YYYY-MM-DD */
  startDate: string | null;
  /** YYYY-MM-DD. Null with a start date means it is still going on. */
  endDate: string | null;
  description: string;
  impact: string[];
  /** ISO 8601 */
  createdAt: string;
  updatedAt: string;
}

const columns = {
  id: activities.id,
  category: activities.category,
  title: activities.title,
  organisation: activities.organisation,
  startDate: activities.startDate,
  endDate: activities.endDate,
  description: activities.description,
  impact: activities.impact,
  createdAt: activities.createdAt,
  updatedAt: activities.updatedAt,
};

type Row = Omit<Activity, "createdAt" | "updatedAt"> & { createdAt: Date; updatedAt: Date };

const toActivity = (row: Row): Activity => ({
  ...row,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

const owned = (userId: string, activityId: string) =>
  and(eq(activities.id, activityId), eq(activities.userId, userId));

/** Still going on first, then the latest end, then the latest start; without dates last. As in the CV text. */
export const activitiesNewestFirst = [
  sql`coalesce(${activities.endDate}, case when ${activities.startDate} is not null then 'infinity'::date end) desc nulls last`,
  sql`${activities.startDate} desc nulls last`,
  desc(activities.createdAt),
  activities.id,
];

/** Every activity of the student, newest first. */
export async function listActivities(userId: string): Promise<Activity[]> {
  const rows = await db()
    .select(columns)
    .from(activities)
    .where(eq(activities.userId, userId))
    .orderBy(...activitiesNewestFirst);
  return rows.map(toActivity);
}

/** The activities added last, for Today. */
export async function recentActivities(userId: string, limit = 3): Promise<Activity[]> {
  const rows = await db()
    .select(columns)
    .from(activities)
    .where(eq(activities.userId, userId))
    .orderBy(desc(activities.createdAt), activities.id)
    .limit(limit);
  return rows.map(toActivity);
}

/** Null when it does not exist or belongs to someone else. `activityId` must be a UUID. */
export async function getActivity(userId: string, activityId: string): Promise<Activity | null> {
  const [row] = await db().select(columns).from(activities).where(owned(userId, activityId));
  return row ? toActivity(row) : null;
}

/** Throws `limit_reached` when the student already has the most activities they can keep. */
export async function createActivity(userId: string, input: NewActivity): Promise<Activity> {
  return db().transaction(async (tx) => {
    // Parallel requests wait here, so each one counts the rows of the one before it.
    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("no key update");
    const [existing] = await tx.select({ total: count() }).from(activities).where(eq(activities.userId, userId));
    if (!existing || existing.total >= MAX_ACTIVITIES) {
      throw new ApiError("limit_reached", {
        message: "You have 1,000 activities, the most you can keep. Delete old ones first.",
      });
    }
    const [row] = await tx.insert(activities).values({ ...input, userId }).returning(columns);
    if (!row) throw new Error("The activity was not saved");
    return toActivity(row);
  });
}

/**
 * Null when it does not exist or belongs to someone else. Throws `invalid_input` when the dates, old and
 * new together, do not fit.
 */
export async function updateActivity(
  userId: string,
  activityId: string,
  patch: ActivityPatch,
): Promise<Activity | null> {
  return db().transaction(async (tx) => {
    const [current] = await tx.select(columns).from(activities).where(owned(userId, activityId)).for("update");
    if (!current) return null;
    const problem = activityDatesProblem(
      patch.startDate === undefined ? current.startDate : patch.startDate,
      patch.endDate === undefined ? current.endDate : patch.endDate,
    );
    if (problem) throw new ApiError("invalid_input", { fields: { ...problem } });
    if (Object.values(patch).every((value) => value === undefined)) return toActivity(current);
    const [row] = await tx.update(activities).set(patch).where(owned(userId, activityId)).returning(columns);
    return row ? toActivity(row) : null;
  });
}

/** False when it does not exist or belongs to someone else. */
export async function deleteActivity(userId: string, activityId: string): Promise<boolean> {
  const deleted = await db().delete(activities).where(owned(userId, activityId)).returning({ id: activities.id });
  return deleted.length > 0;
}

/** The chosen activities, newest first. Null when any id is missing or belongs to someone else. */
export async function activitiesToExport(userId: string, ids: readonly string[]): Promise<Activity[] | null> {
  const wanted = [...new Set(ids)];
  const rows = await db()
    .select(columns)
    .from(activities)
    .where(and(eq(activities.userId, userId), inArray(activities.id, wanted)))
    .orderBy(...activitiesNewestFirst);
  return rows.length === wanted.length ? rows.map(toActivity) : null;
}
