"use client";

import { useEffect, useRef, type HTMLAttributes, type ReactNode, type Ref } from "react";

export type PopKind = "card" | "row" | "panel" | "rise";

type PopTag = "div" | "section" | "ul" | "ol" | "li" | "article" | "header" | "footer" | "dl";

export type PopProps = Omit<HTMLAttributes<HTMLElement>, "style"> & {
  as?: PopTag;
  /** How it arrives: cards pop with a slight tilt, rows step in, panels settle, `rise` is plain. */
  kind?: PopKind;
  /** Animate each direct child, one after another, instead of this element. */
  group?: boolean;
  children: ReactNode;
};

const settled = new WeakMap<Element, number>();
let enter: IntersectionObserver | undefined;
let rearm: IntersectionObserver | undefined;

function arrive(el: HTMLElement) {
  if (el.dataset.pop !== "out") return;
  el.dataset.pop = "in";
  const run = (settled.get(el) ?? 0) + 1;
  settled.set(el, run);
  // Hand the element back once it has landed, so its own hover styles work again.
  void Promise.allSettled(el.getAnimations().map((a) => a.finished)).then(() => {
    if (settled.get(el) === run && el.dataset.pop === "in") el.dataset.pop = "on";
  });
}

function watch(el: HTMLElement) {
  enter ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) if (entry.isIntersecting) arrive(entry.target as HTMLElement);
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
  );
  // Completely below the screen again: ready for the next scroll down. Blocks that leave off the
  // top stay as they are, so scrolling up never shows a gap.
  rearm ??= new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting && entry.boundingClientRect.top > 0) (entry.target as HTMLElement).dataset.pop = "out";
    }
  });
  enter.observe(el);
  rearm.observe(el);
}

/**
 * Pops its content in when it scrolls into view, every time. What is on screen at load is left
 * alone, and without scripts nothing is hidden. A `RollingNumber` inside rolls again with it.
 */
export function Pop({ as = "div", kind = "card", group = false, children, ...rest }: PopProps) {
  const ref = useRef<HTMLElement>(null);
  const known = useRef(new Set<HTMLElement>());

  // Runs after every render, because a refresh can bring new children.
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const items = (group ? [...root.children] : [root]).filter(
      (el): el is HTMLElement => el instanceof HTMLElement && !known.current.has(el),
    );
    if (items.length === 0) return;
    const tops = items.map((el) => el.getBoundingClientRect().top);
    const step = kind === "row" ? 110 : 80;
    items.forEach((el, i) => {
      known.current.add(el);
      el.dataset.popKind = kind;
      el.style.setProperty("--pop-delay", `${Math.min(i, 8) * step}ms`);
      if (kind === "card") el.style.setProperty("--pop-tilt", i % 2 === 0 ? "-2.4deg" : "2.4deg");
      if ((tops[i] ?? 0) >= window.innerHeight * 0.92) el.dataset.pop = "out";
      watch(el);
    });
  });

  useEffect(() => {
    const items = known.current;
    return () => {
      for (const el of items) {
        enter?.unobserve(el);
        rearm?.unobserve(el);
      }
      items.clear();
    };
  }, []);

  const Tag = as as "div";
  return (
    <Tag {...rest} ref={ref as Ref<HTMLDivElement>}>
      {children}
    </Tag>
  );
}
