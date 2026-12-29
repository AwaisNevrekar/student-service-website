"use client";

import { ArchiveRestore, CalendarClock, ListChecks, Percent } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useRef, type MouseEvent } from "react";
import { Parallax } from "@/components/motion/Parallax";
import { Button } from "@/components/ui/Button";
import { CoursePattern } from "@/components/ui/CoursePattern";
import { Tabs } from "@/components/ui/Tabs";
import { useAsyncButton } from "@/components/ui/useAsyncButton";
import { BRAND } from "@/lib/brand";
import { useAddress } from "@/lib/client/address";
import { warmUp } from "@/lib/client/api";
import type { AttendanceRecord } from "@/lib/data/attendance";
import type { CourseDetail } from "@/lib/data/courses";
import { AttendanceTab } from "./AttendanceTab";
import styles from "./course.module.css";
import { CourseMenu } from "./CourseMenu";
import { GradesTab } from "./GradesTab";
import type { TermClasses } from "./timetable";
import { TimetableTab, type OtherClass } from "./TimetableTab";
import { useArchive } from "./useArchive";
import { TAB_NAMES, tabOf, tabTitle } from "./words";

/** A file of its own, fetched after the page is there. */
const CoursePanels = dynamic(() => import("./CoursePanels").then((file) => file.CoursePanels), { ssr: false });

const TABS = [
  { id: "grades", label: TAB_NAMES.grades, href: "?tab=grades", icon: <Percent aria-hidden="true" /> },
  { id: "attendance", label: TAB_NAMES.attendance, href: "?tab=attendance", icon: <ListChecks aria-hidden="true" /> },
  { id: "timetable", label: TAB_NAMES.timetable, href: "?tab=timetable", icon: <CalendarClock aria-hidden="true" /> },
] as const;

/**
 * All three tabs are already here, so a press only changes the address: the new tab shows at once and Back returns.
 * In the capture phase, before the link asks the server for the page again.
 */
function changeTab(event: MouseEvent) {
  const link = (event.target as Element).closest<HTMLAnchorElement>("a[data-glide]");
  if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (link.search !== location.search) history.pushState(null, "", link.search);
}

export type CourseViewProps = {
  detail: CourseDetail;
  /** Null when they could not be read. */
  records: AttendanceRecord[] | null;
  /** The student's own date, "YYYY-MM-DD". */
  today: string;
  term: TermClasses | null;
  /** Class time to the names of the courses at the same time. */
  clashes: Record<string, string[]>;
  others: OtherClass[];
};

export function CourseView({ detail, records, today, term, clashes, others }: CourseViewProps) {
  const { course } = detail;
  const tab = tabOf(useAddress().get("tab"));
  const title = tabTitle(tab, course);
  const tabs = useRef<HTMLDivElement>(null);
  useEffect(warmUp, []);
  // A press on a tab does not ask the server, so the title it gave the page is changed here.
  useEffect(() => {
    document.title = `${title} | ${BRAND}`;
  }, [title]);

  return (
    <div className={styles.page}>
      <div className={styles.top}>
        <header className={`${styles.cover} mat-cloth raise-m enter-settle`} data-theme="dark">
          <div className={styles.print} aria-hidden="true">
            <Parallax cursor={-16} scroll={-20} className={styles.giant}>
              {course.code || course.name}
            </Parallax>
          </div>
          <span className={styles.tape}>
            <CoursePattern pattern={course.pattern} size="fill" />
          </span>
          <div className={styles.title}>
            {course.code ? <p className={styles.code}>{course.code}</p> : null}
            <h1 tabIndex={-1} data-size={course.name.length > 48 ? "s" : course.name.length > 24 ? "m" : "l"}>
              {course.name}
            </h1>
          </div>
          <CourseMenu course={course} />
        </header>
        <div ref={tabs} className={styles.tabs} onClickCapture={changeTab}>
          <Tabs label="Course sections" items={TABS} current={tab} />
        </div>
      </div>
      {course.archivedAt ? (
        <ArchivedNotice
          course={course}
          onGone={() => tabs.current?.querySelector<HTMLElement>("[aria-current]")?.focus({ preventScroll: true })}
        />
      ) : null}
      <div key={tab} className={styles.sheet}>
        {tab === "grades" ? (
          <GradesTab detail={detail} />
        ) : tab === "attendance" ? (
          <AttendanceTab detail={detail} records={records} today={today} term={term} />
        ) : (
          <TimetableTab detail={detail} today={today} clashes={clashes} others={others} />
        )}
      </div>
      <CoursePanels detail={detail} records={records ?? []} />
    </div>
  );
}

/** `onGone`: the course is back, and this will go away with the focus in it. */
function ArchivedNotice({ course, onGone }: { course: CourseDetail["course"]; onGone: () => void }) {
  const setArchived = useArchive(course);
  const { state, run } = useAsyncButton();
  const restore = async (button: HTMLElement): Promise<boolean> => {
    const worked = await setArchived(false);
    if (worked && button === document.activeElement) onGone();
    return worked;
  };
  return (
    <div className={`${styles.archived} mat-sunken`}>
      <p>This course is archived. It is not on Today.</p>
      <Button size="s" iconStart={<ArchiveRestore />} state={state} onClick={({ currentTarget }) => void run(() => restore(currentTarget))}>
        Restore
      </Button>
    </div>
  );
}
