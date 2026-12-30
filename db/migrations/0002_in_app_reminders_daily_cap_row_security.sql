ALTER TABLE "event_reminders" ADD COLUMN "notified_for" timestamp with time zone;--> statement-breakpoint
-- Written by hand, before the table goes: a reminder that already has its notification keeps that fact, or the next run
-- would take it for missed.
UPDATE "event_reminders" SET "notified_for" = "event_reminders"."remind_at"
FROM "reminder_deliveries" AS "d"
WHERE "d"."reminder_id" = "event_reminders"."id" AND "d"."channel" = 'in_app' AND "d"."remind_at" = "event_reminders"."remind_at";--> statement-breakpoint
DROP TABLE "reminder_deliveries" CASCADE;--> statement-breakpoint
ALTER TABLE "email_usage" DROP CONSTRAINT "email_usage_signup_sent_check";--> statement-breakpoint
ALTER TABLE "email_usage" DROP COLUMN "signup_sent";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "email_reminders";--> statement-breakpoint
DROP TYPE "public"."delivery_channel";--> statement-breakpoint
DROP TYPE "public"."delivery_status";--> statement-breakpoint
ALTER TABLE "email_usage" ADD COLUMN "day" date DEFAULT (now() at time zone 'utc')::date NOT NULL;--> statement-breakpoint
ALTER TABLE "email_usage" ADD COLUMN "day_sent" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "email_usage" ADD CONSTRAINT "email_usage_day_sent_check" CHECK ("email_usage"."day_sent" >= 0);--> statement-breakpoint
ALTER TABLE "activities" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "attendance_records" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "auth_tokens" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "class_meetings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "courses" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "email_usage" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "event_reminders" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "grade_components" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "grade_scores" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "notifications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;