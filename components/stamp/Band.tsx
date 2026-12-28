"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { createLoop, type Loop } from "../motion/loop";
import { prefersReducedMotion } from "../motion/media";
import styles from "./stamp.module.css";

export type BandProps = {
  entries: readonly string[];
  /** The entry at the printing line. Changing it rolls the band there. */
  index: number;
  /** Joined end to end, like days and months. Without it the band resists and springs back at both ends. */
  joined?: boolean;
  /** Place and size inside the SVG. The printing line runs through the middle. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Width the text is fitted to, so any display face fills the band. */
  textWidth: number;
  fontSize: number;
  /** Radians between two entries round the wheel. Wider shows less of the neighbours. */
  step?: number;
  /** Can be dragged, flung and tapped. A moment later it rolls back to `index`. */
  live?: boolean;
  /** Rolls in from nine entries back when the page opens. The number is its place in the row. */
  rollIn?: number;
};

const SLOTS = [-2, -1, 0, 1, 2];
const STIFFNESS = 90;
const DAMPING = 14.5;
const REST = 900; // ms a turned band waits before it rolls home

const wrap = (value: number, count: number) => ((value % count) + count) % count;

/** Where an entry sits on the wheel, `angle` away from the printing line. */
function pose(angle: number, cx: number, cy: number, radius: number): string {
  if (Math.abs(angle) >= 1.52) return `translate(${cx} ${cy}) scale(0)`;
  return `translate(${cx} ${(cy + radius * Math.sin(angle)).toFixed(2)}) scale(1 ${Math.cos(angle).toFixed(4)})`;
}

/** One rubber band of numbers on a wheel. Only five entries exist at a time, whatever the length. */
export function Band({
  entries,
  index,
  joined = false,
  x,
  y,
  width,
  height,
  textWidth,
  fontSize,
  step = 0.74,
  live = false,
  rollIn,
}: BandProps) {
  const [start] = useState(index); // the first paint; after it the loop owns the entries
  const slots = useRef<(SVGGElement | null)[]>([]);
  const wheel = useRef({ position: index, speed: 0, target: index, base: index, pace: 1 });
  const drag = useRef<{ y: number; from: number; time: number; last: number; moved: boolean } | null>(null);
  const loop = useRef<Loop | null>(null);
  const home = useRef<ReturnType<typeof setTimeout>>(undefined);

  const cx = x + width / 2;
  const cy = y + height / 2;
  const radius = height / 2;
  const ridge = radius * Math.sin(step / 2); // half way to the next entry
  const count = entries.length;
  const last = count - 1;

  const draw = useRef(() => {});
  useEffect(() => {
    draw.current = () => {
      const w = wheel.current;
      const base = Math.round(w.position);
      SLOTS.forEach((offset, i) => {
        const slot = slots.current[i];
        if (!slot) return;
        slot.setAttribute("transform", pose((base + offset - w.position) * step, cx, cy, radius));
        const text = base === w.base ? null : slot.querySelector("text");
        if (text) text.textContent = entries[joined ? wrap(base + offset, count) : base + offset] ?? "";
      });
      w.base = base;
    };
  }, [count, cx, cy, entries, joined, radius, step]);

  useEffect(() => {
    const made = createLoop((elapsed) => {
      const w = wheel.current;
      const seconds = elapsed * w.pace;
      if (drag.current) {
        draw.current();
        return false; // moves come from the pointer; the next one starts the loop again
      }
      const parts = Math.max(1, Math.ceil(seconds / 0.008));
      for (let i = 0; i < parts; i += 1) {
        w.speed += (-STIFFNESS * (w.position - w.target) - DAMPING * w.speed) * (seconds / parts);
        w.position += w.speed * (seconds / parts);
      }
      const done = Math.abs(w.position - w.target) < 0.003 && Math.abs(w.speed) < 0.03;
      if (done) {
        w.position = w.target;
        w.speed = 0;
      }
      draw.current();
      return !done;
    });
    loop.current = made;
    return () => {
      made.stop();
      clearTimeout(home.current);
    };
  }, []);

  // The date stands there from the first paint, and without scripts it stays. This only spins it once.
  useEffect(() => {
    if (rollIn === undefined || prefersReducedMotion()) return;
    const timer = setTimeout(() => {
      if (drag.current) return;
      wheel.current.position = wheel.current.target - 9;
      wheel.current.pace = 0.5; // slow enough to follow with the eye
      loop.current?.start();
    }, rollIn * 160);
    return () => clearTimeout(timer);
  }, [rollIn]);

  const go = (to: number) => {
    const w = wheel.current;
    w.pace = 1;
    w.target = joined ? to : Math.max(0, Math.min(last, to));
    if (prefersReducedMotion()) {
      w.position = w.target;
      w.speed = 0;
    }
    loop.current?.start();
  };
  /** On a joined band, whichever way round is shorter. */
  const roll = (to: number) => {
    const from = wheel.current.target;
    const ahead = wrap(to - from, count);
    go(joined ? from + (ahead > count / 2 ? ahead - count : ahead) : to);
  };
  const latestRoll = useRef(roll);
  useEffect(() => {
    latestRoll.current = roll;
  });
  useEffect(() => {
    latestRoll.current(index);
  }, [index]);

  const turnTo = (to: number) => {
    go(to);
    clearTimeout(home.current);
    home.current = setTimeout(() => latestRoll.current(index), REST);
  };
  const tap = () => turnTo(!joined && wheel.current.target === last ? 0 : wheel.current.target + 1);

  // Mouse and pen drag. A finger scrolls the page as usual, and a tap moves on by one.
  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (event.pointerType === "touch" || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    clearTimeout(home.current);
    drag.current = { y: event.clientY, from: wheel.current.position, time: event.timeStamp, last: event.clientY, moved: false };
    wheel.current.speed = 0;
    wheel.current.pace = 1;
  };
  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    const w = wheel.current;
    if (!d) return;
    const scale = event.currentTarget.getScreenCTM()?.a ?? 1;
    const perEntry = radius * step * scale;
    if (Math.abs(event.clientY - d.y) > 4) d.moved = true;
    let to = d.from - (event.clientY - d.y) / perEntry;
    if (!joined && to < 0) to *= 0.3;
    if (!joined && to > last) to = last + (to - last) * 0.3;
    const seconds = Math.max(1, event.timeStamp - d.time) / 1000;
    w.speed = w.speed * 0.5 + (-(event.clientY - d.last) / perEntry / seconds) * 0.5;
    w.position = to;
    d.last = event.clientY;
    d.time = event.timeStamp;
    loop.current?.start();
  };
  const onPointerUp = (event: PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d) {
      if (event.pointerType === "touch") tap();
      return; // a mouse button that went down somewhere else
    }
    if (!d.moved) {
      tap();
      return;
    }
    const w = wheel.current;
    if (event.timeStamp - d.time > 80) w.speed = 0;
    turnTo(Math.round(w.position + w.speed * 0.24)); // keeps its release speed and glides to a stop
  };
  const onPointerCancel = () => {
    if (!drag.current) return;
    drag.current = null;
    latestRoll.current(index);
  };
  const handlers = live ? { onPointerDown, onPointerMove, onPointerUp, onPointerCancel } : {};

  return (
    <svg
      {...handlers}
      x={x}
      y={y}
      width={width}
      height={height}
      viewBox={`${x} ${y} ${width} ${height}`}
      overflow="hidden"
      className={live ? styles.live : undefined}
    >
      <rect x={x} y={y} width={width} height={height} className={styles.rubber} />
      <g className={rollIn === undefined ? undefined : styles.rollIn}>
        {SLOTS.map((offset, i) => (
          <g
            key={offset}
            ref={(el) => {
              slots.current[i] = el;
            }}
            transform={pose(offset * step, cx, cy, radius)}
          >
            <path
              className={styles.ridge}
              d={`M${-width / 2} ${(ridge * 0.94).toFixed(1)}H${width / 2}M${-width / 2} ${(ridge * 1.1).toFixed(1)}H${width / 2}`}
            />
            <text className={styles.numeral} y={fontSize * 0.355} fontSize={fontSize} textLength={textWidth} lengthAdjust="spacingAndGlyphs">
              {entries[joined ? wrap(start + offset, count) : start + offset] ?? ""}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
}
