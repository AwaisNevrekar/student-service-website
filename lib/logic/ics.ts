/**
 * iCalendar (RFC 5545) export. Timed entries are written in UTC, so weekly classes are expanded
 * into one VEVENT each: a UTC repeat rule would drift by an hour at a clock change.
 */
import { addDays, expandMeetings, localDate, localDayBounds, type MeetingRule } from "./time";

export interface IcsEvent {
  id: string;
  title: string;
  startsAt: Date;
  endsAt?: Date | null;
  allDay?: boolean;
  notes?: string;
  location?: string;
  /** When to alert. Moments that are over are left out: some apps would ring for them at once. */
  reminders?: readonly Date[];
}

export interface IcsClass extends MeetingRule {
  id: string;
  title: string;
  location?: string;
}

export interface IcsInput {
  calendarName: string;
  timeZone: string;
  now: Date;
  events: readonly IcsEvent[];
  classes?: readonly IcsClass[];
  /** Required for classes to appear: a weekly rule has no end of its own. */
  classRange?: { from: Date; to: Date };
}

const utc = (date: Date): string => date.toISOString().replace(/[-:]|\.\d{3}/g, "");
const basicDate = (date: string): string => date.replaceAll("-", "");

/** Escapes a TEXT value. No raw line break or control character survives, so nothing can be injected. */
function text(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|[\r\n\u0085\u2028\u2029]/g, "\\n")
    .replace(/[\u0000-\u0008\u000A-\u001F\u007F-\u009F]/g, "")
    .replace(/\p{Cs}/gu, "\uFFFD");
}

const uidPart = (value: string): string => value.replace(/[^A-Za-z0-9_-]/g, "");

/** Folds to at most 75 octets a line, never inside a UTF-8 character. */
function fold(line: string): string {
  let out = "";
  let octets = 0;
  for (const char of line) {
    const code = char.codePointAt(0) ?? 0;
    const size = code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    if (octets + size > 75) {
      out += "\r\n ";
      octets = 1;
    }
    out += char;
    octets += size;
  }
  return out;
}

/** "-PT1H30M". Hours and minutes only: a day in a duration may last 23 or 25 hours. */
function duration(minutes: number): string {
  const size = Math.abs(minutes);
  const [hours, rest] = [Math.floor(size / 60), size % 60];
  return `${minutes < 0 ? "-" : ""}PT${hours > 0 ? `${hours}H` : ""}${rest > 0 || hours === 0 ? `${rest}M` : ""}`;
}

/**
 * Outlook skips a trigger that is a fixed time, so each is a distance from the start. It also keeps only the first
 * alarm of an event, and other apps may stop early too, so the one nearest to a day before comes first: a week
 * before is forgotten again, and an hour before is too late for an essay.
 */
function alarms({ startsAt, allDay, reminders = [] }: IcsEvent, timeZone: string, now: Date): string[] {
  const start = allDay ? localDayBounds(localDate(startsAt, timeZone), timeZone).start : startsAt;
  const toADayBefore = (minutes: number) => Math.abs(minutes + 1440);
  return reminders
    .filter((at) => at > now)
    .map((at) => Math.round((at.getTime() - start.getTime()) / 60_000))
    .sort((a, b) => toADayBefore(a) - toADayBefore(b))
    .flatMap((minutes) => [
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      // Required. Apps show the title of the event, and repeating it here could double the size of the file.
      "DESCRIPTION:Reminder",
      `TRIGGER:${duration(minutes)}`,
      "END:VALARM",
    ]);
}

interface Details {
  title: string;
  location?: string;
  notes?: string;
  alarms?: string[];
}

function vevent(uid: string, now: Date, times: string[], { title, location, notes, alarms = [] }: Details): string[] {
  return [
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${utc(now)}`,
    ...times,
    `SUMMARY:${text(title)}`,
    ...(location ? [`LOCATION:${text(location)}`] : []),
    ...(notes ? [`DESCRIPTION:${text(notes)}`] : []),
    ...alarms,
    "END:VEVENT",
  ];
}

function eventTimes(event: IcsEvent, timeZone: string): string[] {
  const { startsAt, endsAt, allDay } = event;
  if (allDay) {
    const first = localDate(startsAt, timeZone);
    const last = endsAt && endsAt > startsAt ? localDate(endsAt, timeZone) : first;
    // DTEND of a date is exclusive.
    return [`DTSTART;VALUE=DATE:${basicDate(first)}`, `DTEND;VALUE=DATE:${basicDate(addDays(last, 1))}`];
  }
  return [`DTSTART:${utc(startsAt)}`, ...(endsAt && endsAt > startsAt ? [`DTEND:${utc(endsAt)}`] : [])];
}

export function buildIcs(input: IcsInput): string {
  const { calendarName, timeZone, now, events, classes = [], classRange } = input;
  const body = events.flatMap((e) =>
    vevent(`event-${uidPart(e.id)}`, now, eventTimes(e, timeZone), {
      title: e.title,
      location: e.location,
      notes: e.notes,
      alarms: alarms(e, timeZone, now),
    }),
  );
  if (classRange) {
    for (const o of expandMeetings(classes, classRange.from, classRange.to, timeZone)) {
      body.push(
        ...vevent(
          `class-${uidPart(o.meeting.id)}-${basicDate(o.date)}`,
          now,
          [`DTSTART:${utc(o.startsAt)}`, `DTEND:${utc(o.endsAt)}`],
          { title: o.meeting.title, location: o.meeting.location },
        ),
      );
    }
  }
  // A VCALENDAR must hold at least one component.
  if (body.length === 0) {
    body.push(
      "BEGIN:VTIMEZONE",
      "TZID:UTC",
      "BEGIN:STANDARD",
      "DTSTART:19700101T000000",
      "TZOFFSETFROM:+0000",
      "TZOFFSETTO:+0000",
      "END:STANDARD",
      "END:VTIMEZONE",
    );
  }
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${text(calendarName)}//Calendar//EN`,
    "CALSCALE:GREGORIAN",
    ...body,
    "END:VCALENDAR",
  ];
  return `${lines.map(fold).join("\r\n")}\r\n`;
}
