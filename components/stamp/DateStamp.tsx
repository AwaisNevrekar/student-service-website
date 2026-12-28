"use client";

import { useId, useImperativeHandle, useRef, type Ref } from "react";
import { prefersReducedMotion } from "../motion/media";
import { cx } from "../ui/cx";
import { Band } from "./Band";
import styles from "./stamp.module.css";
import { useLean } from "./useLean";

export type DateStampHandle = {
  /** Pulls back, strikes, and settles. Calling it again half way starts over from where it is. */
  strike: () => void;
};

export type DateStampProps = {
  ref?: Ref<DateStampHandle>;
  /** Local date, `YYYY-MM-DD`. Changing it rolls the bands. */
  date: string;
  /** `hero` is meant to run off the page. */
  size?: "s" | "m" | "l" | "hero";
  /** Leans to the mouse; bands can be dragged, flung and tapped, then roll back to the date. */
  interactive?: boolean;
  /** The bands roll in to the date once, when the page opens. With reduced motion they fade in. */
  rollIn?: boolean;
  /** Called at the moment of contact. Show the `StampMark` here. */
  onStrike?: () => void;
  /** Read out by screen readers. Leave it out when the date is also in the text nearby. */
  label?: string;
  className?: string;
};

const DAYS = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, "0"));
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const FIRST_YEAR = 2000;
const YEARS = Array.from({ length: 100 }, (_, i) => String(FIRST_YEAR + i));

const sizes = { s: styles.s, m: styles.m, l: styles.l, hero: styles.hero };

/** The subject: a library date stamp with turning number bands. One large one per screen. */
export function DateStamp({ ref, date, size = "l", interactive = false, rollIn = false, onStrike, label, className }: DateStampProps) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const ground = useRef<HTMLDivElement>(null);
  const contact = useRef<ReturnType<typeof setTimeout>>(undefined);

  const [year = 2000, month = 1, day = 1] = date.split("-").map(Number);

  useLean(root, interactive);

  useImperativeHandle(
    ref,
    () => ({
      strike() {
        const el = body.current;
        if (!el) return;
        clearTimeout(contact.current);
        if (prefersReducedMotion()) {
          onStrike?.();
          return;
        }
        const from = getComputedStyle(el).transform;
        for (const animation of el.getAnimations()) animation.cancel();
        const duration = 820;
        const hit = 0.47;
        el.animate(
          [
            { transform: from === "none" ? "translateY(0) rotate(0deg)" : from, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
            { offset: 0.34, transform: "translateY(-13%) rotate(-3.5deg)", easing: "cubic-bezier(0.7, 0, 1, 0.6)" },
            { offset: hit, transform: "translateY(1.6%) scale(1.035, 0.94)", easing: "linear" },
            // It rests on the card for a moment; without that the blow does not read.
            { offset: hit + 0.09, transform: "translateY(1.8%) scale(1.03, 0.952)", easing: "cubic-bezier(0.45, 0, 0.15, 1)" },
            { offset: 0.78, transform: "translateY(-1.8%) scale(0.988, 1.014)", easing: "cubic-bezier(0.45, 0, 0.15, 1)" },
            { transform: "translateY(0) rotate(0deg)" },
          ],
          { duration },
        );
        ground.current?.animate(
          [
            { transform: "none", opacity: 1 },
            { offset: 0.34, transform: "scale(0.8, 1.5)", opacity: 0.45 },
            { offset: hit, transform: "scale(1.06, 0.8)", opacity: 1 },
            { transform: "none", opacity: 1 },
          ],
          { duration },
        );
        contact.current = setTimeout(() => onStrike?.(), duration * hit);
      },
    }),
    [onStrike],
  );

  const common = { y: 346, height: 310, fontSize: 112, live: interactive };
  return (
    <div
      ref={root}
      className={cx(styles.stamp, sizes[size], className)}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <div ref={ground} className={styles.ground} />
      <div ref={body} className={styles.body}>
        <svg className={styles.art} viewBox="0 0 860 762">
          <defs>
            <linearGradient id={`${id}lathe`}>
              <stop offset="0" className={styles.c4} />
              <stop offset="0.16" className={styles.c3} />
              <stop offset="0.34" className={styles.c1} />
              <stop offset="0.48" className={styles.c2} />
              <stop offset="0.8" className={styles.c3} />
              <stop offset="1" className={styles.c4} />
            </linearGradient>
            <linearGradient id={`${id}steel`}>
              <stop offset="0" className={styles.s3} />
              <stop offset="0.3" className={styles.s1} />
              <stop offset="0.55" className={styles.s2} />
              <stop offset="0.86" className={styles.s3} />
              <stop offset="1" className={styles.s2} />
            </linearGradient>
            <linearGradient id={`${id}face`} x1="0" y1="0" x2="0.35" y2="1">
              <stop offset="0" className={styles.c1} />
              <stop offset="0.12" className={styles.c2} />
              <stop offset="1" className={styles.c3} />
            </linearGradient>
            <linearGradient id={`${id}curve`} x2="0" y2="1">
              <stop offset="0" className={styles.dark} stopOpacity="0.94" />
              <stop offset="0.14" className={styles.dark} stopOpacity="0.56" />
              <stop offset="0.34" className={styles.dark} stopOpacity="0.08" />
              <stop offset="0.44" className={styles.light} stopOpacity="0.28" />
              <stop offset="0.6" className={styles.dark} stopOpacity="0" />
              <stop offset="0.84" className={styles.dark} stopOpacity="0.5" />
              <stop offset="1" className={styles.dark} stopOpacity="0.95" />
            </linearGradient>
          </defs>

          {/* Turned knob, collar */}
          <path d="M306 112C306 18 554 18 554 112C554 168 488 174 480 218V250H380V218C372 174 306 168 306 112Z" fill={`url(#${id}lathe)`} />
          <ellipse cx="376" cy="84" rx="34" ry="15" transform="rotate(-28 376 84)" className={styles.glint} />
          <rect x="370" y="238" width="120" height="30" rx="5" fill={`url(#${id}steel)`} />
          <rect x="344" y="262" width="172" height="26" rx="8" fill={`url(#${id}steel)`} />
          <path d="M344 276H516" className={styles.seam} />

          {/* Thumb wheels */}
          {[34, 778].map((x) => (
            <g key={x}>
              <rect x={x} y="440" width="48" height="122" rx="10" fill={`url(#${id}steel)`} />
              <path className={styles.knurl} d={Array.from({ length: 9 }, (_, i) => `M${x + 3} ${453 + i * 12}h42`).join("")} />
            </g>
          ))}

          {/* Housing */}
          <path d="M70 384C70 312 124 284 206 284H654C736 284 790 312 790 384V700H70Z" fill={`url(#${id}face)`} />
          <path d="M74 384C74 316 126 288 206 288H654C734 288 786 316 786 384" className={styles.edgeLight} />
          <path d="M786 384V698" className={styles.edgeDark} />
          <text x="430" y="328" className={styles.engraved}>
            DATE DUE
          </text>
          {[128, 732].map((x) => (
            <g key={x}>
              <circle cx={x} cy="322" r="11" fill={`url(#${id}steel)`} />
              <path d={`M${x - 7} 327L${x + 7} 317`} className={styles.slot} />
            </g>
          ))}

          {/* Window and bands */}
          <rect x="88" y="336" width="684" height="332" rx="24" className={styles.recess} />
          <path d="M100 664Q92 660 90 644M112 668H748Q770 668 771 644" className={styles.recessLip} />
          <Band {...common} rollIn={rollIn ? 0 : undefined} x={100} width={176} textWidth={136} entries={DAYS} joined index={day - 1} />
          <Band {...common} rollIn={rollIn ? 1 : undefined} x={284} width={228} textWidth={190} entries={MONTHS} joined index={month - 1} />
          <Band {...common} rollIn={rollIn ? 2 : undefined} x={520} width={240} textWidth={204} entries={YEARS} index={year - FIRST_YEAR} />
          <rect x="100" y="346" width="660" height="310" fill={`url(#${id}curve)`} pointerEvents="none" />
          {/* The printing line */}
          <path d="M86 477L116 501L86 525ZM774 477L744 501L774 525Z" className={styles.pointer} />

          {/* Foot and rubber */}
          <rect x="48" y="692" width="764" height="42" rx="10" fill={`url(#${id}steel)`} />
          <path d="M52 712H808" className={styles.seam} />
          <rect x="92" y="734" width="676" height="24" rx="4" className={styles.die} />
        </svg>
      </div>
    </div>
  );
}
