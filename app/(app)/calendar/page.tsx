import type { Metadata } from "next";
import { Calendar } from "@/components/calendar/Calendar";
import { isDay, isView, spanOf } from "@/components/calendar/range";
import { EventPanel } from "@/components/event/EventPanel";
import { requireUser } from "@/lib/auth/require-user";
import { listCourses } from "@/lib/data/courses";
import { getEvent, listCalendar } from "@/lib/data/events";
import { addDays, localDate, localDayBounds } from "@/lib/logic";

export const metadata: Metadata = { title: "Calendar" };

const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const { id: userId, timezone, weekStart } = await requireUser();
  const params = await searchParams;
  const text = (key: string): string | null => {
    const value = params[key];
    return typeof value === "string" ? value : null;
  };

  const now = new Date();
  const chosen = text("date");
  const wantedView = text("view");
  const view = isView(wantedView) ? wantedView : "month";
  // A reminder leads to an event without naming its day, so the calendar opens on that day.
  const landing = isDay(chosen) ? null : await landingDay(userId, text("event"), text("on"), timezone);
  const date = isDay(chosen) ? chosen : (landing ?? localDate(now, timezone));

  const span = spanOf(view, date, weekStart);
  const range = {
    from: localDayBounds(span.from, timezone).start,
    to: localDayBounds(addDays(span.from, span.days), timezone).start,
  };
  const [data, active] = await Promise.all([listCalendar(userId, range), listCourses(userId, { archived: false })]);
  const nothingHere = data.events.length === 0 && data.classes.length === 0;
  // Only a student without class times, and with nothing in view, is asked about all other years. It is one short query.
  const isEmpty =
    nothingHere && active.every(({ meetings }) => meetings.length === 0)
      ? (await listCalendar(userId, { from: new Date("2000-01-02"), to: new Date("2099-12-31") })).events.length === 0
      : false;

  return (
    <>
      <Calendar
        first={{ span, data, readId: crypto.randomUUID() }}
        courses={active.map(({ course: { id, name, code, pattern } }) => ({ id, name, code, pattern }))}
        isEmpty={isEmpty}
        landing={landing}
        readAt={now.toISOString()}
      />
      <EventPanel />
    </>
  );
}

async function landingDay(userId: string, eventId: string | null, heldOn: string | null, timezone: string): Promise<string | null> {
  if (eventId && ID.test(eventId)) {
    const event = await getEvent(userId, eventId);
    const day = event && localDate(new Date(event.startsAt), timezone);
    return isDay(day) ? day : null;
  }
  return isDay(heldOn) ? heldOn : null;
}
