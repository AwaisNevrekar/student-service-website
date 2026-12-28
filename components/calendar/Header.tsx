import { CalendarDays, CalendarRange, ChevronLeft, ChevronRight, List } from "lucide-react";
import { Button, IconButton } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import styles from "./calendar.module.css";
import { Filters } from "./Filters";
import type { CourseLabel, Filter } from "./items";
import { monthTitle, type View } from "./range";
import { Turn } from "./Turn";

const VIEW_OPTIONS = [
  { value: "month", label: "Month", icon: <CalendarDays aria-hidden="true" /> },
  { value: "week", label: "Week", icon: <CalendarRange aria-hidden="true" /> },
  { value: "agenda", label: "Agenda", icon: <List aria-hidden="true" /> },
] as const;

/** What the two arrows do, for each view. */
const STEPS: Record<View, string> = { month: "month", week: "week", agenda: "4 weeks" };

export type HeaderProps = {
  view: View;
  date: string;
  courses: readonly CourseLabel[];
  filter: Filter;
  onView: (view: View) => void;
  onStep: (direction: -1 | 1) => void;
  onToday: () => void;
};

/** The month on a band that rolls, the arrows, the views and the filters. */
export function Header({ view, date, courses, filter, onView, onStep, onToday }: HeaderProps) {
  const title = monthTitle(date);
  return (
    <header className={styles.header}>
      <div className={styles.bar}>
        <h1 tabIndex={-1} className={`${styles.title} enter-settle`}>
          <span className="sr-only" aria-live="polite">
            Calendar, {title}
          </span>
          <span aria-hidden="true">
            <Turn look="band" id={date.slice(0, 7)} level={0} order={date.slice(0, 7)}>
              {title}
            </Turn>
          </span>
        </h1>
        <div className={styles.steps}>
          <IconButton label={`Previous ${STEPS[view]}`} variant="secondary" onClick={() => onStep(-1)}>
            <ChevronLeft aria-hidden="true" />
          </IconButton>
          <IconButton label={`Next ${STEPS[view]}`} variant="secondary" onClick={() => onStep(1)}>
            <ChevronRight aria-hidden="true" />
          </IconButton>
        </div>
        <Button className={styles.today} onClick={onToday}>
          Today
        </Button>
      </div>
      <div className={styles.bar}>
        <SegmentedControl label="View" hideLabel fill options={VIEW_OPTIONS} value={view} onChange={onView} className={styles.views} />
        <div className={styles.headFilters}>
          <Filters courses={courses} filter={filter} look="row" />
        </div>
      </div>
    </header>
  );
}
