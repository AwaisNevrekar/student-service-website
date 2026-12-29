import { X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { Select } from "@/components/ui/Field";
import { Chip } from "@/components/ui/Status";
import { KIND_ICONS } from "@/components/forms/kinds";
import { setFilter } from "@/lib/client/panel";
import { EVENT_TYPES, EVENT_WORDS } from "@/lib/schemas/events";
import styles from "./filters.module.css";
import type { CourseLabel, Filter } from "./items";

export const clearFilter = (): void => setFilter({ course: null, type: null });

export type FiltersProps = {
  courses: readonly CourseLabel[];
  filter: Filter;
  /** `row`: in the header, where the first choice says what it is about. `card`: with their labels. */
  look: "row" | "card";
};

/** Which course and which kind. Both live in the address. */
export function Filters({ courses, filter, look }: FiltersProps) {
  return (
    <div className={cx(styles.filters, styles[look])}>
      <Select label="Course" value={filter.course ?? ""} onChange={(event) => setFilter({ course: event.target.value || null })}>
        <option value="">All courses</option>
        {courses.map(({ id, name, code }) => (
          <option key={id} value={id}>
            {code ? `${code}, ${name}` : name}
          </option>
        ))}
      </Select>
      <Select label="Kind" value={filter.type ?? ""} onChange={(event) => setFilter({ type: event.target.value || null })}>
        <option value="">All kinds</option>
        {EVENT_TYPES.map((type) => (
          <option key={type} value={type}>
            {EVENT_WORDS[type]}
          </option>
        ))}
      </Select>
    </div>
  );
}

/** Above the grid where the filters themselves are further down, so nobody takes a filtered month for an empty one. */
export function ActiveFilter({ courses, filter, onClear }: Omit<FiltersProps, "look"> & { onClear: () => void }) {
  const course = courses.find(({ id }) => id === filter.course);
  const Icon = filter.type ? KIND_ICONS[filter.type] : null;
  return (
    <div className={styles.active}>
      {course ? <Chip pattern={course.pattern}>{course.code || course.name}</Chip> : null}
      {filter.type && Icon ? <Chip icon={<Icon aria-hidden="true" />}>{EVENT_WORDS[filter.type]}</Chip> : null}
      <Button size="s" variant="ghost" iconStart={<X />} onClick={onClear}>
        Clear filter
      </Button>
    </div>
  );
}
