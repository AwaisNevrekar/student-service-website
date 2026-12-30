import { BellRing, ClockAlert, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { Pop } from "@/components/motion/Pop";
import { Tilt } from "@/components/motion/Tilt";
import { Card } from "@/components/ui/Card";
import { cx } from "@/components/ui/cx";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { RollingNumber } from "@/components/ui/RollingNumber";
import { RuledRow } from "@/components/ui/RuledRow";
import { StatusTag } from "@/components/ui/Status";
import { activitiesToText, type ActivityInput } from "@/lib/logic/activityText";
import { summariseAttendance } from "@/lib/logic/attendance";
import { summariseGrades } from "@/lib/logic/grades";
import { offsetLabel } from "@/lib/logic/reminders";
import { Calculator } from "./Calculator";
import { ExampleTab } from "./ExampleTab";
import styles from "./features.module.css";
import { ExampleDate } from "./today";

/* ---- Example data. Made up, and marked `Example` on the page. ---- */

const PARTS = [
  { name: "Assignments", scored: "8 of 10, 45 of 50", weight: 30, expectedCount: 3, scores: [{ score: 8, maxScore: 10 }, { score: 45, maxScore: 50 }] },
  { name: "Midterm", scored: "72 of 100", weight: 30, expectedCount: 1, scores: [{ score: 72, maxScore: 100 }] },
  { name: "Final", scored: "No scores yet", weight: 40, expectedCount: 1, scores: [] },
];

const TERM = { plannedClasses: 30, attendedBefore: 0, missedBefore: 0, attendedRecords: 14, missedRecords: 4, minAttendance: 75 };

const ACTIVITY: ActivityInput = {
  category: "volunteering",
  title: "Beach clean-up team leader",
  organisation: "Student Volunteers Club",
  startDate: "2025-09-01",
  endDate: null,
  impact: ["Led a team of 12 students at 4 clean-up days", "Planned transport and safety for each trip"],
};

type FeatureProps = {
  title: string;
  text: string;
  material?: "card" | "cloth";
  /** Which of the eight edge holes is cut open. */
  notch: number;
  layout: string | undefined;
  children: ReactNode;
};

function Feature({ title, text, material = "card", notch, layout, children }: FeatureProps) {
  return (
    <Pop as="article" kind="panel" className={styles.place}>
      <Card material={material} raise="l" pad="none" notch={notch} className={cx(styles.feature, layout)}>
        <div className={styles.words}>
          <h3>{title}</h3>
          <p>{text}</p>
        </div>
        {children}
      </Card>
    </Pop>
  );
}

function Reminders({ serverDate }: { serverDate: string }) {
  // Due tomorrow at 23:59, so a day before is today, and a week before has passed.
  return (
    <Tilt className={styles.reminders}>
      <Card raise="m" pad="none">
        <ExampleTab />
        <RuledRow as="div" lead={<ExampleDate serverDate={serverDate} days={1} look="cell" />} title="Lab report 2" meta="23:59" className={styles.due} />
        <p className={styles.sub}>Reminders</p>
        <Pop as="ul" kind="row" group className={styles.offsets}>
          <li>
            <ClockAlert aria-hidden="true" />
            <p>
              <b>{offsetLabel(10080)}:</b> this time has passed, so it will not appear.
            </p>
          </li>
          <li className={styles.on}>
            <BellRing aria-hidden="true" />
            <p>
              <b>{offsetLabel(1440)}:</b> <ExampleDate serverDate={serverDate} days={0} look="words" />, 23:59
            </p>
          </li>
          <li className={styles.on}>
            <BellRing aria-hidden="true" />
            <p>
              <b>{offsetLabel(120)}:</b> <ExampleDate serverDate={serverDate} days={1} look="words" />, 21:59
            </p>
          </li>
        </Pop>
      </Card>
    </Tilt>
  );
}

function Grades() {
  const summary = summariseGrades(PARTS);
  const current = summary.state === "graded" ? summary.current : 0;
  return (
    <>
      <div className={styles.parts}>
        <Card raise="m" pad="none">
          <ExampleTab />
          <ul>
            {PARTS.map(({ name, scored, weight }) => (
              <li key={name}>
                <span>{name}</span>
                <span className={styles.scored}>{scored}</span>
                <span className={styles.weight}>{weight}%</span>
              </li>
            ))}
          </ul>
          <p className={styles.current}>
            <span>Current grade</span>
            <RollingNumber value={current} decimals={1} suffix="%" className={styles.currentValue} />
          </p>
        </Card>
      </div>
      <Pop kind="rise" className={styles.calculator}>
        <Calculator parts={PARTS.map(({ weight, expectedCount, scores }) => ({ weight, expectedCount, scores }))} />
      </Pop>
    </>
  );
}

function Attendance() {
  const { plannedClasses, minAttendance, missed, required, maxMisses, canMiss } = summariseAttendance(TERM);
  return (
    <div className={styles.attendance}>
      <ExampleTab />
      <div className={styles.answer}>
        <StatusTag tone="normal" icon={<ShieldCheck />}>
          Safe
        </StatusTag>
        <p className={styles.sentence}>
          You can miss <RollingNumber value={canMiss} className={styles.three} /> more classes and still meet the {minAttendance}% minimum.
        </p>
      </div>
      <div className={styles.sum}>
        <ProgressBar label="Missed" value={missed} max={maxMisses} valueText={`${missed} of ${maxMisses}`} />
        <Pop as="ol" kind="row" group className={styles.lines}>
          <li>
            {minAttendance}% of {plannedClasses} = {(plannedClasses * minAttendance) / 100}, rounded up to {required}.
          </li>
          <li>
            {plannedClasses} − {required} = {maxMisses}.
          </li>
          <li>
            {maxMisses} − {missed} = <b>{canMiss} more.</b>
          </li>
        </Pop>
      </div>
    </div>
  );
}

function Activities() {
  return (
    <Tilt max={2.5} className={styles.activities}>
      {/* White paper on the cloth, in both themes: this is what gets printed. */}
      <div data-theme="light" className={cx(styles.sheet, "mat-card raise-l")}>
        <ExampleTab />
        <div className={styles.half}>
          <h4>{ACTIVITY.title}</h4>
          <p className={styles.org}>{ACTIVITY.organisation}</p>
          <p className={styles.period}>Sep 2025 to Present</p>
          <ul>
            {ACTIVITY.impact?.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </div>
        <p className={styles.text}>{activitiesToText([ACTIVITY])}</p>
      </div>
    </Tilt>
  );
}

/** Four cards from a drawer. On a wide screen each one slides over the last; on a phone they are plain cards. */
export function Features({ serverDate }: { serverDate: string }) {
  return (
    <section id="features" tabIndex={-1} aria-labelledby="features-title" className={styles.section}>
      <Pop kind="rise">
        <h2 id="features-title">Four things to track, one place to look</h2>
      </Pop>
      <div className={styles.pile}>
        <Feature
          notch={0}
          layout={styles.deadlines}
          title="Deadlines that remind you"
          text="Add an assignment or an exam in a few seconds. Choose when to be reminded, and the app shows it the next time you look."
        >
          <Reminders serverDate={serverDate} />
        </Feature>
        <Feature
          notch={2}
          material="cloth"
          layout={styles.grades}
          title="The grade you still need"
          text="Enter scores as you get them. Then choose a target and see the average you need on the work that is left."
        >
          <Grades />
        </Feature>
        <Feature
          notch={4}
          layout={styles.classes}
          title="The classes you can still miss"
          text="Mark each class with one tap. See the number that matters, and the sum behind it."
        >
          <Attendance />
        </Feature>
        <Feature
          notch={6}
          material="cloth"
          layout={styles.cv}
          title="Your activities, ready for a CV"
          text="Write down clubs, research, volunteering and certificates while you remember them. Copy them as text or download a Word file."
        >
          <Activities />
        </Feature>
      </div>
    </section>
  );
}
