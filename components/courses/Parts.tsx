"use client";

import { ChevronRight, CircleDashed, Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { memo, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DateCell } from "@/components/ui/RuledRow";
import { StatusTag } from "@/components/ui/Status";
import { toast } from "@/components/ui/Toast";
import { useAsyncButton } from "@/components/ui/useAsyncButton";
import { api } from "@/lib/client/api";
import { forgetCourses } from "@/lib/client/courses";
import { openPanel } from "@/lib/client/panel";
import type { GradeScore } from "@/lib/data/courses";
import type { GradeSummary } from "@/lib/logic/grades";
import styles from "./grades.module.css";
import type { Part } from "./partKinds";
import { counted, NO_GRADE, oneDecimal, plain } from "./words";

/** More scores than this fold away behind `Show all`. */
const SHOWN = 6;

/** The record card: every part of the grade and its scores. It does not depend on the target, so it stays still while that moves. */
export const Parts = memo(function Parts({ parts, grade }: { parts: readonly Part[]; grade: GradeSummary }) {
  return (
    <Card as="section" raise="m" pad="none" stack aria-labelledby="parts-title" className={styles.ledger}>
      <header className={styles.ledgerHead}>
        <h2 id="parts-title">Parts</h2>
        <div>
          <Button iconStart={<Plus />} onClick={() => openPanel({ add: "component" })}>
            Add a part
          </Button>
          <Button variant="accent" iconStart={<Plus />} onClick={() => openPanel({ add: "score" })}>
            Add a score
          </Button>
        </div>
      </header>
      {parts.map((part, i) => (
        <PartRows key={part.id} part={part} mean={grade.components[i]?.mean ?? null} />
      ))}
    </Card>
  );
});

function PartRows({ part, mean }: { part: Part; mean: number | null }) {
  const id = useId();
  const [all, setAll] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const { name, scores, expectedCount } = part;
  const shown = all ? scores : scores.slice(0, SHOWN);
  const showAll = () => {
    flushSync(() => setAll(true));
    // The first new score stands where the button was, and takes its focus.
    list.current?.querySelectorAll("button")[SHOWN]?.focus();
  };
  return (
    <section className={styles.part} aria-labelledby={id}>
      <header className={styles.partHead}>
        <h3 id={id}>{name}</h3>
        <dl className={styles.facts}>
          <div>
            <dt>Weight</dt>
            <dd>{plain(part.weight, 2)}%</dd>
          </div>
          {mean === null ? null : (
            <div>
              <dt>Average</dt>
              <dd>{oneDecimal(mean)}%</dd>
            </div>
          )}
        </dl>
        <div className={styles.partFoot}>
          {scores.length === 0 ? (
            <StatusTag tone="quiet" icon={<CircleDashed />}>
              {NO_GRADE.no_scores}
            </StatusTag>
          ) : (
            <p>
              {scores.length > expectedCount ? "" : `${scores.length} of `}
              {counted(Math.max(scores.length, expectedCount), "score")}
            </p>
          )}
          <div className={styles.partButtons}>
            <Button size="s" variant="ghost" iconStart={<Pencil />} aria-label={`Edit ${name}`} onClick={() => openPanel({ edit: "component", id: part.id })}>
              Edit
            </Button>
            <Button size="s" iconStart={<Plus />} aria-label={`Add score, ${name}`} onClick={() => openPanel({ add: "score", id: part.id })}>
              Add score
            </Button>
          </div>
        </div>
      </header>
      {scores.length > expectedCount ? <TooMany part={part} /> : null}
      {shown.length > 0 ? (
        <ul ref={list} className={styles.scores}>
          {shown.map((score) => (
            <ScoreRow key={score.id} score={score} />
          ))}
        </ul>
      ) : null}
      {shown.length < scores.length ? (
        <Button variant="ghost" size="s" className={styles.showAll} onClick={showAll}>
          Show all {scores.length} scores
        </Button>
      ) : null}
    </section>
  );
}

function ScoreRow({ score }: { score: GradeScore }) {
  return (
    <li className={styles.score}>
      <div className={styles.date}>{score.scoredOn ? <DateCell date={score.scoredOn} /> : null}</div>
      <button type="button" className={styles.scoreName} onClick={() => openPanel({ edit: "score", id: score.id })}>
        {score.title}
      </button>
      <span className={styles.raw}>
        {plain(score.score, 2)} of {plain(score.maxScore, 2)}
      </span>
      <span className={styles.percent}>{oneDecimal((100 * score.score) / score.maxScore)}%</span>
      <ChevronRight className={styles.go} aria-hidden="true" />
    </li>
  );
}

function TooMany({ part }: { part: Part }) {
  const router = useRouter();
  const { state, run } = useAsyncButton();
  const count = part.scores.length;
  const fix = async () => {
    const answer = await api("PATCH", `/api/components/${part.id}`, { expectedCount: count });
    if (!answer.ok) {
      toast({ title: answer.error.message, tone: "problem" });
      return false;
    }
    forgetCourses();
    toast({ title: "Changes saved." });
    router.refresh();
    return true;
  };
  return (
    <div className={styles.tooMany}>
      <p>
        You have {counted(count, "score")} and expected {part.expectedCount}. We count all {count}.
      </p>
      <Button size="s" state={state} aria-label={`Change to ${count}, ${part.name}`} onClick={() => void run(fix)}>
        Change to {count}
      </Button>
    </div>
  );
}
