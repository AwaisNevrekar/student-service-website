import { sql, type SQL } from "drizzle-orm";
import {
  boolean,
  char,
  check,
  date,
  foreignKey,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

/**
 * docs/CONTRACT.md section 3. Every child points at its parent with (parent_id, user_id), so Postgres
 * itself refuses a link to another user's record. Check constraints repeat the contract's input limits.
 */

const id = () => uuid().primaryKey().defaultRandom();
const instant = () => timestamp({ withTimezone: true, mode: "date" });
const createdAt = () => instant().notNull().defaultNow();
const updatedAt = () =>
  instant()
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
const percent = () => numeric({ precision: 5, scale: 2, mode: "number" });
const points = () => numeric({ precision: 7, scale: 2, mode: "number" });
const owner = () =>
  uuid()
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });

const length = (column: AnyPgColumn, min: number, max: number): SQL =>
  sql`char_length(${column}) between ${sql.raw(String(min))} and ${sql.raw(String(max))}`;
const between = (column: AnyPgColumn, min: number, max: number): SQL =>
  sql`${column} between ${sql.raw(String(min))} and ${sql.raw(String(max))}`;

export const tokenPurpose = pgEnum("token_purpose", ["verify_email", "reset_password"]);
export const componentKind = pgEnum("component_kind", [
  "assignment",
  "quiz",
  "midterm",
  "final",
  "project",
  "other",
]);
export const attendanceStatus = pgEnum("attendance_status", ["attended", "missed"]);
export const eventType = pgEnum("event_type", ["assignment", "exam", "class", "custom"]);
export const deliveryChannel = pgEnum("delivery_channel", ["in_app", "email"]);
export const deliveryStatus = pgEnum("delivery_status", ["pending", "sending", "sent", "failed", "skipped"]);
export const notificationKind = pgEnum("notification_kind", ["reminder", "attendance"]);
export const activityCategory = pgEnum("activity_category", [
  "club",
  "research",
  "competition",
  "volunteering",
  "role",
  "certification",
  "other",
]);

export const users = pgTable(
  "users",
  {
    id: id(),
    username: text().notNull(),
    usernameKey: text().notNull().unique("users_username_key_key"),
    email: text().notNull(),
    emailKey: text().notNull().unique("users_email_key_key"),
    passwordHash: text().notNull(),
    emailVerifiedAt: instant(),
    timezone: text().notNull().default("Asia/Dubai"),
    weekStart: smallint().notNull().default(1),
    defaultMinAttendance: percent().notNull().default(75),
    defaultReminderOffsets: integer().array().notNull().default([10080, 1440, 120]),
    emailReminders: boolean().notNull().default(true),
    onboardedAt: instant(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("users_username_check", sql`${length(t.username, 3, 24)} and ${t.username} ~ '^[a-zA-Z][a-zA-Z0-9_-]*$'`),
    check("users_username_key_check", sql`${t.usernameKey} = lower(${t.username})`),
    check("users_email_check", length(t.email, 3, 254)),
    check("users_email_key_check", sql`${t.emailKey} = lower(btrim(${t.email}))`),
    check("users_timezone_check", length(t.timezone, 1, 64)),
    check("users_week_start_check", between(t.weekStart, 0, 6)),
    check("users_default_min_attendance_check", between(t.defaultMinAttendance, 0, 100)),
    check(
      "users_default_reminder_offsets_check",
      sql`cardinality(${t.defaultReminderOffsets}) <= 5 and 0 <= all(${t.defaultReminderOffsets}) and 43200 >= all(${t.defaultReminderOffsets})`,
    ),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    userId: owner(),
    tokenHash: text().notNull().unique("sessions_token_hash_key"),
    createdAt: createdAt(),
    lastSeenAt: instant().notNull().defaultNow(),
    idleExpiresAt: instant().notNull(),
    absoluteExpiresAt: instant().notNull(),
  },
  (t) => [
    index("sessions_user_idx").on(t.userId),
    check("sessions_expiry_check", sql`${t.idleExpiresAt} <= ${t.absoluteExpiresAt}`),
  ],
);

export const authTokens = pgTable(
  "auth_tokens",
  {
    id: id(),
    userId: owner(),
    purpose: tokenPurpose().notNull(),
    tokenHash: text().notNull().unique("auth_tokens_token_hash_key"),
    expiresAt: instant().notNull(),
    usedAt: instant(),
    createdAt: createdAt(),
  },
  (t) => [index("auth_tokens_user_idx").on(t.userId, t.purpose)],
);

export const courses = pgTable(
  "courses",
  {
    id: id(),
    userId: owner(),
    name: text().notNull(),
    code: text().notNull().default(""),
    pattern: smallint().notNull().default(0),
    targetGrade: percent(),
    plannedClasses: integer().notNull().default(0),
    minAttendance: percent().notNull().default(75),
    attendedBefore: integer().notNull().default(0),
    missedBefore: integer().notNull().default(0),
    archivedAt: instant(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("courses_id_user_key").on(t.id, t.userId),
    index("courses_user_idx").on(t.userId, t.createdAt),
    check("courses_name_check", length(t.name, 1, 80)),
    check("courses_code_check", length(t.code, 0, 20)),
    check("courses_pattern_check", between(t.pattern, 0, 7)),
    check("courses_target_grade_check", between(t.targetGrade, 0, 100)),
    check("courses_planned_classes_check", between(t.plannedClasses, 0, 500)),
    check("courses_min_attendance_check", between(t.minAttendance, 0, 100)),
    check("courses_attended_before_check", between(t.attendedBefore, 0, 500)),
    check("courses_missed_before_check", between(t.missedBefore, 0, 500)),
  ],
);

export const classMeetings = pgTable(
  "class_meetings",
  {
    id: id(),
    userId: owner(),
    courseId: uuid().notNull(),
    weekday: smallint().notNull(),
    startMinute: integer().notNull(),
    endMinute: integer().notNull(),
    location: text().notNull().default(""),
    startsOn: date({ mode: "string" }),
    endsOn: date({ mode: "string" }),
  },
  (t) => [
    foreignKey({
      name: "class_meetings_course_fk",
      columns: [t.courseId, t.userId],
      foreignColumns: [courses.id, courses.userId],
    }).onDelete("cascade"),
    unique("class_meetings_id_user_key").on(t.id, t.userId),
    index("class_meetings_user_course_idx").on(t.userId, t.courseId),
    check("class_meetings_weekday_check", between(t.weekday, 0, 6)),
    check("class_meetings_start_minute_check", between(t.startMinute, 0, 1439)),
    check("class_meetings_end_minute_check", sql`${t.endMinute} > ${t.startMinute} and ${t.endMinute} <= 1440`),
    check("class_meetings_location_check", length(t.location, 0, 120)),
    check("class_meetings_dates_check", sql`${t.endsOn} >= ${t.startsOn}`),
  ],
);

export const gradeComponents = pgTable(
  "grade_components",
  {
    id: id(),
    userId: owner(),
    courseId: uuid().notNull(),
    name: text().notNull(),
    kind: componentKind().notNull(),
    weight: percent().notNull(),
    expectedCount: integer().notNull().default(1),
    position: integer().notNull().default(0),
  },
  (t) => [
    foreignKey({
      name: "grade_components_course_fk",
      columns: [t.courseId, t.userId],
      foreignColumns: [courses.id, courses.userId],
    }).onDelete("cascade"),
    unique("grade_components_id_user_key").on(t.id, t.userId),
    index("grade_components_user_course_idx").on(t.userId, t.courseId, t.position),
    check("grade_components_name_check", length(t.name, 1, 120)),
    check("grade_components_weight_check", sql`${t.weight} > 0 and ${t.weight} <= 100`),
    check("grade_components_expected_count_check", between(t.expectedCount, 1, 50)),
    check("grade_components_position_check", sql`${t.position} >= 0`),
  ],
);

export const gradeScores = pgTable(
  "grade_scores",
  {
    id: id(),
    userId: owner(),
    componentId: uuid().notNull(),
    title: text().notNull(),
    score: points().notNull(),
    maxScore: points().notNull(),
    scoredOn: date({ mode: "string" }),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      name: "grade_scores_component_fk",
      columns: [t.componentId, t.userId],
      foreignColumns: [gradeComponents.id, gradeComponents.userId],
    }).onDelete("cascade"),
    index("grade_scores_user_component_idx").on(t.userId, t.componentId),
    check("grade_scores_title_check", length(t.title, 1, 120)),
    check("grade_scores_max_score_check", sql`${t.maxScore} > 0 and ${t.maxScore} <= 10000`),
    check("grade_scores_score_check", sql`${t.score} >= 0 and ${t.score} <= 1.5 * ${t.maxScore}`),
  ],
);

export const attendanceRecords = pgTable(
  "attendance_records",
  {
    id: id(),
    userId: owner(),
    courseId: uuid().notNull(),
    meetingId: uuid(),
    heldOn: date({ mode: "string" }).notNull(),
    status: attendanceStatus().notNull(),
    note: text().notNull().default(""),
  },
  (t) => [
    foreignKey({
      name: "attendance_records_course_fk",
      columns: [t.courseId, t.userId],
      foreignColumns: [courses.id, courses.userId],
    }).onDelete("cascade"),
    // The migration narrows this to SET NULL (meeting_id): a removed class time keeps its records.
    foreignKey({
      name: "attendance_records_meeting_fk",
      columns: [t.meetingId, t.userId],
      foreignColumns: [classMeetings.id, classMeetings.userId],
    }).onDelete("set null"),
    uniqueIndex("attendance_records_meeting_day_key")
      .on(t.meetingId, t.heldOn)
      .where(sql`${t.meetingId} is not null`),
    index("attendance_records_user_course_idx").on(t.userId, t.courseId, t.heldOn),
    check("attendance_records_note_check", length(t.note, 0, 2000)),
  ],
);

export const events = pgTable(
  "events",
  {
    id: id(),
    userId: owner(),
    courseId: uuid(),
    type: eventType().notNull(),
    title: text().notNull(),
    notes: text().notNull().default(""),
    location: text().notNull().default(""),
    startsAt: instant().notNull(),
    endsAt: instant(),
    allDay: boolean().notNull().default(false),
    completedAt: instant(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // The migration narrows this to SET NULL (course_id): deleting a course keeps its events.
    foreignKey({
      name: "events_course_fk",
      columns: [t.courseId, t.userId],
      foreignColumns: [courses.id, courses.userId],
    }).onDelete("set null"),
    unique("events_id_user_key").on(t.id, t.userId),
    index("events_user_starts_idx").on(t.userId, t.startsAt),
    index("events_user_course_idx").on(t.userId, t.courseId),
    check("events_title_check", length(t.title, 1, 120)),
    check("events_notes_check", length(t.notes, 0, 2000)),
    check("events_location_check", length(t.location, 0, 120)),
    check("events_ends_at_check", sql`${t.endsAt} >= ${t.startsAt}`),
  ],
);

export const eventReminders = pgTable(
  "event_reminders",
  {
    id: id(),
    userId: owner(),
    eventId: uuid().notNull(),
    offsetMinutes: integer().notNull(),
    remindAt: instant().notNull(),
    skippedAt: instant(),
  },
  (t) => [
    foreignKey({
      name: "event_reminders_event_fk",
      columns: [t.eventId, t.userId],
      foreignColumns: [events.id, events.userId],
    }).onDelete("cascade"),
    unique("event_reminders_id_user_key").on(t.id, t.userId),
    unique("event_reminders_event_offset_key").on(t.eventId, t.offsetMinutes),
    index("event_reminders_user_event_idx").on(t.userId, t.eventId),
    index("event_reminders_remind_at_idx").on(t.remindAt),
    check("event_reminders_offset_check", between(t.offsetMinutes, 0, 43200)),
  ],
);

export const reminderDeliveries = pgTable(
  "reminder_deliveries",
  {
    id: id(),
    userId: owner(),
    reminderId: uuid().notNull(),
    channel: deliveryChannel().notNull(),
    remindAt: instant().notNull(),
    status: deliveryStatus().notNull(),
    attempts: integer().notNull().default(0),
    claimedAt: instant(),
    sentAt: instant(),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      name: "reminder_deliveries_reminder_fk",
      columns: [t.reminderId, t.userId],
      foreignColumns: [eventReminders.id, eventReminders.userId],
    }).onDelete("cascade"),
    unique("reminder_deliveries_once_key").on(t.reminderId, t.channel, t.remindAt),
    index("reminder_deliveries_user_idx").on(t.userId, t.reminderId),
    index("reminder_deliveries_open_idx")
      .on(t.createdAt)
      .where(sql`${t.status} in ('pending', 'sending')`),
    check("reminder_deliveries_attempts_check", sql`${t.attempts} >= 0`),
  ],
);

export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    userId: owner(),
    kind: notificationKind().notNull(),
    title: text().notNull(),
    body: text().notNull(),
    href: text(),
    dedupeKey: text().notNull(),
    readAt: instant(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("notifications_user_dedupe_key").on(t.userId, t.dedupeKey),
    index("notifications_user_created_idx").on(t.userId, t.createdAt),
  ],
);

export const activities = pgTable(
  "activities",
  {
    id: id(),
    userId: owner(),
    category: activityCategory().notNull(),
    title: text().notNull(),
    organisation: text().notNull().default(""),
    startDate: date({ mode: "string" }),
    endDate: date({ mode: "string" }),
    description: text().notNull().default(""),
    impact: text().array().notNull().default([]),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("activities_user_start_idx").on(t.userId, t.startDate),
    check("activities_title_check", length(t.title, 1, 120)),
    check("activities_organisation_check", length(t.organisation, 0, 120)),
    check("activities_description_check", length(t.description, 0, 2000)),
    check("activities_dates_check", sql`${t.endDate} >= ${t.startDate}`),
    // Each bullet's own limit (1 to 240) is checked by Zod; a check constraint cannot loop over an array.
    check(
      "activities_impact_check",
      sql`cardinality(${t.impact}) <= 8 and char_length(array_to_string(${t.impact}, '')) <= 1920`,
    ),
  ],
);

/** Emails sent per calendar month (UTC), for the hard cap. Holds no user data. */
export const emailUsage = pgTable(
  "email_usage",
  {
    month: char({ length: 7 }).primaryKey(),
    sent: integer().notNull(),
    /** The part of `sent` that went to addresses nobody has confirmed. */
    signupSent: integer().notNull().default(0),
  },
  (t) => [
    check("email_usage_month_check", sql`${t.month} ~ '^[0-9]{4}-[0-9]{2}$'`),
    check("email_usage_sent_check", sql`${t.sent} >= 0`),
    check("email_usage_signup_sent_check", sql`${t.signupSent} >= 0`),
  ],
);
