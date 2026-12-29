"use client";

import {
  Award,
  BadgeCheck,
  ChevronDown,
  ChevronRight,
  FlaskConical,
  HeartHandshake,
  PencilLine,
  Shapes,
  Trophy,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useMemo, useState } from "react";
import { PanelLink } from "@/components/today/PanelLink";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { useAddress } from "@/lib/client/address";
import { focusHeading } from "@/lib/client/focus";
import { setFilter } from "@/lib/client/panel";
import type { Activity } from "@/lib/data/activities";
import {
  ACTIVITY_CATEGORIES,
  ACTIVITY_HEADINGS,
  structureActivities,
  type ActivityCategory,
  type ActivityEntry,
  type ActivitySection,
} from "@/lib/logic/activityText";
import styles from "./activities.module.css";
import { useFolds } from "./useFolds";

const ICONS: Record<ActivityCategory, LucideIcon> = {
  club: Users,
  research: FlaskConical,
  competition: Trophy,
  volunteering: HeartHandshake,
  role: BadgeCheck,
  certification: Award,
  other: Shapes,
};

/** With more than this the categories fold. */
const MANY = 20;

/** The pressed button can go away with the filter. Then `All` has the focus, or the heading where one category needs no filter. */
function showAll(): void {
  setFilter({ category: null });
  requestAnimationFrame(() => {
    const all = document.querySelector<HTMLElement>("[data-all]");
    if (all) all.focus();
    else focusHeading();
  });
}

/** The student's activities behind one guide card for each category, as in the drawer of a card catalogue. */
export function Drawer({ activities }: { activities: readonly Activity[] }) {
  const sections = useMemo(() => structureActivities(activities), [activities]);
  const wanted = useAddress().get("category");
  const only = ACTIVITY_CATEGORIES.find((category) => category === wanted) ?? null;
  const shown = only ? sections.filter(({ category }) => category === only) : sections;

  const folds = activities.length > MANY && !only;
  const { list, open, toggle, show } = useFolds<ActivityCategory>(sections.slice(0, 1).map(({ category }) => category));

  // Something new must not land in a card that is closed.
  const [last, setLast] = useState(activities);
  if (activities !== last) {
    setLast(activities);
    const known = new Set(last.map(({ id }) => id));
    for (const { id, category } of activities) if (!known.has(id) && !open.has(category)) show(category);
  }

  return (
    <>
      {sections.length > 1 || only ? <Filter sections={sections} only={only} /> : null}
      {shown.length > 0 ? (
        <ul key={only ?? "all"} ref={list} className={styles.drawer}>
          {shown.map((section) => (
            <Guide
              key={section.category}
              section={section}
              open={!folds || open.has(section.category)}
              onToggle={folds ? () => toggle(section.category) : undefined}
            />
          ))}
        </ul>
      ) : only ? (
        <div className={`${styles.nothing} enter-rise`}>
          <p role="status">No activities in {ACTIVITY_HEADINGS[only]}.</p>
          <Button onClick={showAll}>Show all</Button>
        </div>
      ) : null}
    </>
  );
}

function Filter({ sections, only }: { sections: readonly ActivitySection[]; only: ActivityCategory | null }) {
  const choices: { category: ActivityCategory | null; word: string }[] = [
    { category: null, word: "All" },
    ...sections.map(({ category, heading }) => ({ category, word: heading })),
  ];
  return (
    <div role="group" aria-label="Category" className={styles.filter}>
      {choices.map(({ category, word }) => (
        <button
          key={word}
          type="button"
          aria-pressed={category === only}
          data-all={category === null ? "" : undefined}
          className={styles.choice}
          onClick={(event) => {
            event.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
            if (category === null) showAll();
            else setFilter({ category });
          }}
        >
          {word}
        </button>
      ))}
    </div>
  );
}

function Guide({ section, open, onToggle }: { section: ActivitySection; open: boolean; onToggle?: () => void }) {
  const { category, heading, entries } = section;
  const Icon = ICONS[category];
  const id = `category-${category}`;
  const label = (
    <>
      <Icon className={styles.icon} aria-hidden="true" />
      <span>{heading}</span>
    </>
  );
  return (
    <li className={styles.guide} data-fold={category} data-slot={ACTIVITY_CATEGORIES.indexOf(category)} data-folded={open ? undefined : ""}>
      <section aria-labelledby={id}>
        <h2 id={id} className={`${styles.tab} mat-card`}>
          {onToggle ? (
            <button type="button" className={styles.toggle} aria-expanded={open} aria-controls={`${id}-list`} onClick={onToggle}>
              {label}
              <span className={styles.count}>{entries.length}</span>
              <ChevronDown className={styles.sign} aria-hidden="true" />
            </button>
          ) : (
            label
          )}
        </h2>
        <div className={`${styles.sheet} mat-card`}>
          <ul id={`${id}-list`} data-fold-body="" className={styles.entries}>
            {open ? entries.map((entry) => <Entry key={entry.id} entry={entry} />) : null}
          </ul>
        </div>
      </section>
    </li>
  );
}

function Entry({ entry }: { entry: ActivityEntry }) {
  const { id, title, organisation, period, bullets, description } = entry;
  const [from, to] = period?.split(" to ") ?? [];
  return (
    <li className={styles.entry}>
      <div className={styles.what}>
        <h3 className={styles.title}>
          {id ? (
            <PanelLink panel="activity" id={id} className={styles.link}>
              {title}
            </PanelLink>
          ) : (
            title
          )}
        </h3>
        {organisation ? <p className={styles.organisation}>{organisation}</p> : null}
      </div>
      {from ? (
        <p className={styles.period}>
          <span className={styles.from}>{from}</span> {to ? <span>to {to}</span> : null}
        </p>
      ) : null}
      <div className={cx(styles.points, bullets.length === 0 && styles.plain)}>
        {bullets.length > 0 ? (
          <ul>
            {bullets.map((point, i) => (
              <li key={i}>{point}</li>
            ))}
          </ul>
        ) : (
          <>
            {description ? <p className={styles.description}>{description}</p> : null}
            <p className={styles.hint}>
              <PencilLine aria-hidden="true" />
              Add key points to make this stronger on a CV.
            </p>
          </>
        )}
      </div>
      <ChevronRight className={styles.go} aria-hidden="true" />
    </li>
  );
}
