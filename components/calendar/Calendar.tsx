"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { openAddOf } from "@/components/shell/addKind";
import type { DateStampHandle } from "@/components/stamp/DateStamp";
import { Button } from "@/components/ui/Button";
import { Disclosure } from "@/components/ui/Disclosure";
import { EmptyState, ErrorState } from "@/components/ui/States";
import { useAccount } from "@/lib/client/account";
import { useAddress } from "@/lib/client/address";
import { useCalendarData, type FirstRead } from "@/lib/client/calendar";
import { focusHeading } from "@/lib/client/focus";
import { setFilter } from "@/lib/client/panel";
import { markKeyboard, somethingIsOpen, useSingleKeys } from "@/lib/client/shortcuts";
import { addDays, localDate, relativeDayLabel, zonedTimeToUtc } from "@/lib/logic";
import { EVENT_TYPES } from "@/lib/schemas/events";
import { AgendaSheet } from "./AgendaSheet";
import styles from "./calendar.module.css";
import { ClassPanel } from "./ClassPanel";
import { DayCard } from "./DayCard";
import { DownloadCalendar } from "./DownloadCalendar";
import { ActiveFilter, clearFilter, Filters } from "./Filters";
import { Header } from "./Header";
import { arrange, NOTHING, type CourseLabel, type Filter } from "./items";
import { MonthSheet } from "./MonthSheet";
import { covers, daysOf, isDay, isView, spanOf, stepFrom, VIEWS, weekFrom, type Span, type View } from "./range";
import { Turn } from "./Turn";
import { WeekSheet } from "./WeekSheet";

export type CalendarProps = {
  /** The range of the address, read on the server. */
  first: FirstRead;
  /** Active courses. */
  courses: readonly CourseLabel[];
  /** Nothing has ever been added, in any month. */
  isEmpty: boolean;
  /** The day of the event or class a link leads to, when the address has no day of its own. */
  landing: string | null;
  /** When the server read it, ISO 8601, so that the first paint is the same on both sides. */
  readAt: string;
};

/** Coming back to a tab after this long, the page is read again. */
const OLD_MS = 5 * 60_000;

const NO_FILTER: Filter = { course: null, type: null };

const spanKey = ({ from, days }: Span): string => `${from}+${days}`;

/** `/calendar`: month, week and agenda, with the card of the chosen day. Everything that can be chosen is in the address. */
export function Calendar({ first, courses, isEmpty, landing, readAt }: CalendarProps) {
  const router = useRouter();
  const { timezone, weekStart } = useAccount();
  const params = useAddress();
  const [now, setNow] = useState(() => new Date(readAt));
  const today = localDate(now, timezone);

  /* ---- What the address says ---- */

  const wantedView = params.get("view");
  const view: View = isView(wantedView) ? wantedView : "month";
  const wantedDate = params.get("date");
  const date = isDay(wantedDate) ? wantedDate : (landing ?? today);
  const courseOf = useMemo(() => new Map(courses.map((course) => [course.id, course])), [courses]);
  const wantedCourse = params.get("course");
  const wantedType = params.get("type");
  const course = wantedCourse && courseOf.has(wantedCourse) ? wantedCourse : null;
  const type = EVENT_TYPES.find((one) => one === wantedType) ?? null;
  const filter = useMemo<Filter>(() => ({ course, type }), [course, type]);
  const isFiltered = course !== null || type !== null;

  // Without this, closing the panel of a link would jump from its day back to today.
  useEffect(() => {
    if (landing && !new URLSearchParams(location.search).has("date")) setFilter({ date: landing });
  }, [landing]);

  /* ---- The data, and what is drawn while it is on its way ---- */

  const [direction, setDirection] = useState<-1 | 1>(1);
  const want = spanOf(view, date, weekStart);
  const nearby = useMemo<Span[]>(() => {
    const next = stepFrom(view, date, direction);
    const back = direction === 1 ? -1 : 1;
    // Two steps ahead, because whoever turns a card once often turns it again.
    const steps = [next, stepFrom(view, next, direction), stepFrom(view, date, back)].map((day) => spanOf(view, day, weekStart));
    // The month round a week also has the weeks beside it, and makes the change back instant.
    return view === "week" ? [spanOf("month", date, weekStart), ...steps] : steps;
  }, [date, direction, view, weekStart]);
  const { data, failure, retry } = useCalendarData(first, want, nearby, timezone);

  // The old grid stays until the new one is ready.
  const [board, setBoard] = useState({ view, date, span: want, data: data ?? first.data });
  if (data && (board.data !== data || board.view !== view || board.date !== date || spanKey(board.span) !== spanKey(want))) {
    setBoard({ view, date, span: want, data });
  }
  const waiting = data === null && failure === null;
  const boardKey = spanKey(board.span);
  const { days, shown } = useMemo(() => {
    const [from = "", length = "0"] = boardKey.split("+");
    return arrange(board.data, { from, days: Number(length) }, { courses: courseOf, filter, timeZone: timezone, now });
  }, [board.data, boardKey, courseOf, filter, now, timezone]);
  const dates = useMemo(() => {
    const [from = "", length = "0"] = boardKey.split("+");
    return daysOf({ from, days: Number(length) });
  }, [boardKey]);

  /* ---- The clock ---- */

  const lastRead = useRef(0);
  useEffect(() => {
    lastRead.current = performance.now();
  }, [first.readId]);
  useEffect(() => {
    // Midnight comes, and deadlines pass, while the page is open.
    const tick = () => document.visibilityState === "visible" && setNow(new Date());
    const onReturn = () => {
      tick();
      if (document.visibilityState === "visible" && performance.now() - lastRead.current > OLD_MS && !somethingIsOpen()) router.refresh();
    };
    const timer = setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [router]);

  /* ---- Moving ---- */

  /** The day number the student chose, so that January 31 comes back after February 28. */
  const dayNumber = useRef<number | null>(null);
  /** The grid or the list had the focus, so the new one gets it too. */
  const takeFocus = useRef(false);
  const [stop, setStop] = useState(date);
  const [stopFor, setStopFor] = useState(date);
  if (stopFor !== date) {
    setStopFor(date);
    setStop(date);
  }

  const select = useCallback(
    (to: string) => {
      if (!isDay(to)) return;
      dayNumber.current = null;
      setDirection(to < date ? -1 : 1);
      setFilter({ date: to });
    },
    [date, setDirection],
  );
  const step = useCallback(
    (way: -1 | 1) => {
      dayNumber.current ??= Number(date.slice(8));
      const to = stepFrom(view, date, way, dayNumber.current);
      if (!isDay(to)) return;
      setDirection(way);
      setFilter({ date: to });
    },
    [date, setDirection, view],
  );
  const goToday = useCallback(() => {
    dayNumber.current = null;
    setDirection(date > today ? -1 : 1);
    setFilter({ date: null });
  }, [date, setDirection, today]);
  const showView = useCallback((next: View) => {
    const search = new URLSearchParams(location.search);
    if (next === (search.get("view") ?? "month")) return;
    if (next === "month") search.delete("view");
    else search.set("view", next);
    // A step of its own: Back returns to the view before.
    history.pushState(null, "", `${location.pathname}${search.size > 0 ? `?${search}` : ""}`);
  }, []);
  useSingleKeys({
    t: goToday,
    ...Object.fromEntries(VIEWS.map((one) => [one.charAt(0), () => showView(one)])),
  });

  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The frame may only glide once every style sheet is there, or it would start on the wrong day.
    const live = () => root.current?.setAttribute("data-live", "");
    if (document.readyState === "complete") live();
    else addEventListener("load", live, { once: true });
    return () => removeEventListener("load", live);
  }, []);
  /** Where the keyboard goes on: at the chosen day of the grid, or at the first day of the agenda. */
  const placeOf = useCallback(
    (day: string) => root.current?.querySelector<HTMLElement>(`[data-place="here"] :is([data-day="${day}"], h2)`),
    [],
  );
  useEffect(() => {
    if (!takeFocus.current || board.date !== date) return;
    takeFocus.current = false;
    placeOf(stop)?.focus({ preventScroll: true });
  }, [board.date, date, placeOf, stop]);
  /** The button for this goes away with the filter. */
  const showEverything = () => {
    clearFilter();
    requestAnimationFrame(() => placeOf(stop)?.focus());
  };

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
      const cell = (event.target as HTMLElement).closest<HTMLElement>("[data-day]");
      const at = cell?.dataset.day;
      if (!at) return;
      const isMonth = view === "month";
      const weekday = daysOf({ from: weekFrom(at, weekStart), days: 7 }).indexOf(at);
      const moves: Record<string, number | undefined> = {
        ArrowLeft: -1,
        ArrowRight: 1,
        ArrowUp: isMonth ? -7 : undefined,
        ArrowDown: isMonth ? 7 : undefined,
        Home: -weekday,
        End: 6 - weekday,
      };
      const move = moves[event.key];
      if (move !== undefined) {
        const to = addDays(at, move);
        event.preventDefault();
        markKeyboard();
        takeFocus.current = true;
        // Past the edge of the card the next one comes, and with it the day.
        if (covers(board.span, { from: to, days: 1 })) {
          setStop(to);
          if (to === stop) takeFocus.current = false;
        } else select(to);
      } else if (event.key === "PageUp" || event.key === "PageDown") {
        event.preventDefault();
        markKeyboard();
        takeFocus.current = true;
        step(event.key === "PageUp" ? -1 : 1);
      } else if ((event.key === "Enter" || event.key === " ") && event.target === cell && isMonth) {
        event.preventDefault();
        markKeyboard();
        takeFocus.current = true;
        select(at);
      }
    },
    [board.span, select, step, stop, view, weekStart],
  );
  const pick = useCallback(
    (to: string) => {
      // A day of another month turns the card, and the focus must not go down with the old one.
      takeFocus.current = true;
      select(to);
    },
    [select],
  );

  /* ---- The chosen day ---- */

  const relative = (day: string) => relativeDayLabel(zonedTimeToUtc(day, 0, "UTC"), zonedTimeToUtc(today, 0, "UTC"), "UTC");
  const inSight = covers(board.span, { from: date, days: 1 });
  const items = inSight ? (days.get(date) ?? NOTHING) : null;

  // Something was added to this day: the stamp strikes it.
  const stamp = useRef<DateStampHandle>(null);
  const before = useRef({ readId: first.readId, date, count: items?.length ?? 0 });
  const count = items?.length ?? 0;
  useEffect(() => {
    const old = before.current;
    before.current = { readId: first.readId, date, count };
    if (old.readId !== first.readId && old.date === date && count > old.count) stamp.current?.strike();
  }, [count, date, first.readId]);

  /* ---- The class of the address ---- */

  const meetingId = params.get("class");
  const heldOn = params.get("on");
  const classId = meetingId && isDay(heldOn) ? `${meetingId}.${heldOn}` : null;
  const [lastClass, setLastClass] = useState(classId);
  if (classId && classId !== lastClass) setLastClass(classId);
  // A filter hides classes from the grid, not from the panel that a link opens.
  const classItem = useMemo(() => {
    const day = lastClass?.slice(-10) ?? "";
    if (!lastClass) return null;
    const all = arrange(board.data, { from: day, days: 1 }, { courses: courseOf, filter: NO_FILTER, timeZone: timezone, now });
    return all.days.get(day)?.find(({ id }) => id === lastClass) ?? null;
  }, [board.data, courseOf, lastClass, now, timezone]);

  /* ---- Drawing ---- */

  const nothingFits = isFiltered && shown === 0;
  /** The same on the card of the day, where the day itself stays. */
  const showEverythingHere = () => {
    document.getElementById("calendar-day")?.focus({ preventScroll: true });
    clearFilter();
  };
  const addFirst = () => openAddOf("assignment");
  const empty = isEmpty ? (
    <EmptyState title="Your calendar is empty." level={3} className={styles.none} actions={<Button onClick={addFirst}>Add an assignment</Button>}>
      <p>Add an assignment, an exam or your class times.</p>
    </EmptyState>
  ) : nothingFits ? (
    <EmptyState title="Nothing matches this filter." level={3} className={styles.none} actions={<Button onClick={showEverythingHere}>Clear filter</Button>} />
  ) : undefined;

  const dayCard = (
    <DayCard
      key="day"
      date={date}
      today={today}
      when={relative(date)}
      items={items}
      empty={empty}
      headOnly={view === "agenda"}
      stamp={stamp}
    />
  );
  const sheet = (
    <div key="board" className={styles.board} data-view={board.view} aria-busy={waiting} data-waiting={waiting ? "" : undefined}>
      <p className="sr-only" role="status">
        {waiting ? "Loading your calendar" : ""}
      </p>
      {failure ? (
        <div className={`${styles.failure} mat-card raise-m`}>
          <ErrorState
            title="We could not load your calendar."
            actions={
              <Button
                variant="primary"
                onClick={() => {
                  focusHeading();
                  retry();
                }}
              >
                Try again
              </Button>
            }
          >
            <p>Check your connection and try again.</p>
          </ErrorState>
        </div>
      ) : (
        <Turn
          look="pile"
          id={`${board.view} ${board.view === "month" ? board.date.slice(0, 7) : board.span.from}`}
          level={VIEWS.indexOf(board.view)}
          order={board.span.from}
        >
          {board.view === "month" ? (
            <MonthSheet
              dates={dates}
              month={board.date.slice(0, 7)}
              days={days}
              today={today}
              selected={board.date}
              stop={dates.includes(stop) ? stop : board.date}
              onSelect={pick}
              onKeyDown={onKeyDown}
            />
          ) : board.view === "week" ? (
            <WeekSheet dates={dates} days={days} today={today} selected={board.date} onSelect={pick} onKeyDown={onKeyDown} />
          ) : (
            <AgendaSheet
              dates={dates}
              days={days}
              today={today}
              empty={isEmpty ? "Your calendar is empty." : nothingFits ? "Nothing matches this filter." : "Nothing in these 4 weeks."}
              hint={isEmpty ? "Add an assignment, an exam or your class times." : undefined}
              more={
                isEmpty ? (
                  <Button onClick={addFirst}>Add an assignment</Button>
                ) : nothingFits ? (
                  <Button key="clear" onClick={showEverything}>
                    Clear filter
                  </Button>
                ) : (
                  <Button
                    key="next"
                    onClick={() => {
                      takeFocus.current = true;
                      step(1);
                      root.current?.scrollIntoView({ block: "start", behavior: "instant" });
                    }}
                  >
                    Show the next 4 weeks
                  </Button>
                )
              }
            />
          )}
        </Turn>
      )}
    </div>
  );

  return (
    <>
      <div ref={root} className={styles.page}>
        <div className={styles.layout}>
          <Header view={view} date={date} courses={courses} filter={filter} onView={showView} onStep={step} onToday={goToday} />
          {isFiltered ? (
            <div className={styles.filtered}>
              <ActiveFilter courses={courses} filter={filter} onClear={showEverything} />
            </div>
          ) : null}
          {/* In the agenda the button to add would come after four weeks of lines, so there it goes first. */}
          {view === "agenda" ? [dayCard, sheet] : [sheet, dayCard]}
          <div className={styles.foot}>
            <div className={styles.footFilters}>
              <Disclosure summary="Filter">
                <Filters courses={courses} filter={filter} look="card" />
              </Disclosure>
            </div>
            <DownloadCalendar />
          </div>
        </div>
      </div>
      <ClassPanel
        open={classId !== null}
        item={classItem}
        waiting={waiting}
        today={today}
        when={isDay(heldOn) ? relative(heldOn) : ""}
      />
    </>
  );
}
