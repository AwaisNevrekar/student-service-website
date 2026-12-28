"use client";

import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "./media";

export type GlidePillProps = {
  /** The `data-glide` value of the current item, or null when no item is current. */
  active: string | null;
  /** `x` for a bar, `y` for a side bar. */
  axis?: "x" | "y";
};

/** Near and far edge along the axis, and where the pill sits across it. */
type Edges = { near: number; far: number };
type Flight = { from: Edges; to: Edges; start: number; duration: number };
type Track = { edges: Edges; cross: number; thick: number; length: number };

function between({ from, to }: Pick<Flight, "from" | "to">, t: number): Edges {
  const forward = to.near + to.far > from.near + from.far;
  const lead = 1 - (1 - t) ** 4; // the front edge arrives sooner
  const trail = 1 - (1 - t) ** 2.6; // the back edge follows: stretch, then settle
  return {
    near: from.near + (to.near - from.near) * (forward ? trail : lead),
    far: from.far + (to.far - from.far) * (forward ? lead : trail),
  };
}

/**
 * The solid accent pill behind the current item. Put it first inside a `position: relative`
 * container whose items carry `data-glide="<key>"`. It leaves on the click, before `active`
 * changes, and turns mid-flight. The item it sits behind gets `data-glide-on`, so its label can
 * change colour. Without scripts, style `[aria-current]` items inside `:not([data-glide-ready])`.
 */
export function GlidePill({ active, axis = "x" }: GlidePillProps) {
  const near = useRef<HTMLSpanElement>(null);
  const middle = useRef<HTMLSpanElement>(null);
  const far = useRef<HTMLSpanElement>(null);
  const go = useRef<(key: string | null, animate: boolean) => void>(undefined);
  // The item the reader clicked, until `active` catches up with it. A slower, older navigation
  // that lands in between must not pull the marker back.
  const wanted = useRef<string | null>(null);
  const latest = useRef(active);

  useEffect(() => {
    const pieces = [near.current, middle.current, far.current];
    const box = near.current?.parentElement;
    if (!box || pieces.some((p) => p === null)) return;
    const els = pieces as HTMLSpanElement[];
    const horizontal = axis === "x";
    let current: string | null = null;
    let track: Track | undefined;
    let flight: Flight | undefined;
    let giveUp: ReturnType<typeof setTimeout> | undefined;

    const item = (key: string) =>
      [...box.querySelectorAll<HTMLElement>("[data-glide]")].find((el) => el.dataset.glide === key);

    const measure = (el: HTMLElement): Track => {
      let x = 0;
      let y = 0;
      for (let node: HTMLElement | null = el; node && node !== box; node = node.offsetParent as HTMLElement | null) {
        x += node.offsetLeft;
        y += node.offsetTop;
      }
      const [start, cross] = horizontal ? [x, y] : [y, x];
      const [length, thick] = horizontal ? [el.offsetWidth, el.offsetHeight] : [el.offsetHeight, el.offsetWidth];
      return { edges: { near: start, far: start + length }, cross, thick, length };
    };

    // Each cap is half a pill. Along x that is half the height; along y, half the item's height.
    const capOf = (t: Track) => (horizontal ? t.thick : t.length) / 2;
    const place = (t: Track, e: Edges): string[] => {
      const cap = capOf(t);
      const span = Math.max(0, e.far - e.near - cap * 2 + 2);
      const at = (along: number, scale = "") =>
        `translate3d(${horizontal ? along : t.cross}px, ${horizontal ? t.cross : along}px, 0)${scale}`;
      return [
        at(e.near),
        at(e.near + cap - 1, horizontal ? ` scaleX(${span / 100})` : ` scaleY(${span / 100})`),
        at(e.far - cap),
      ];
    };
    const size = (t: Track) => {
      const cap = capOf(t);
      els.forEach((el, i) => {
        const along = i === 1 ? 100 : cap;
        el.style.setProperty("width", `${horizontal ? along : t.thick}px`);
        el.style.setProperty("height", `${horizontal ? t.thick : along}px`);
        el.style.setProperty("transform-origin", "0 0");
        const r = `${cap}px`;
        const radius = horizontal ? [`${r} 0 0 ${r}`, "0", `0 ${r} ${r} 0`] : [`${r} ${r} 0 0`, "0", `0 0 ${r} ${r}`];
        el.style.setProperty("border-radius", radius[i] ?? "0");
      });
    };
    const mark = (key: string | null) => {
      for (const el of box.querySelectorAll<HTMLElement>("[data-glide]")) {
        el.toggleAttribute("data-glide-on", el.dataset.glide === key);
      }
    };

    go.current = (key, animate) => {
      const el = key === null ? undefined : item(key);
      mark(el ? key : null);
      box.toggleAttribute("data-glide-empty", !el);
      if (!el) {
        current = null;
        flight = undefined;
        return;
      }
      if (animate && key === current) return; // already there, or on its way
      const next = measure(el);
      let from = track?.edges;
      if (flight) from = between(flight, Math.min(1, (performance.now() - flight.start) / flight.duration));
      const glide = animate && from !== undefined && current !== null && !prefersReducedMotion();
      for (const piece of els) for (const animation of piece.getAnimations()) {
        if (!(animation instanceof CSSTransition)) animation.cancel();
      }
      current = key;
      track = next;
      size(next);
      const rest = place(next, next.edges);
      els.forEach((piece, i) => piece.style.setProperty("transform", rest[i] ?? "none"));
      flight = undefined;
      if (!glide || from === undefined) return;

      const distance = Math.abs(next.edges.near - from.near);
      const duration = 420 + Math.min(140, distance * 0.28);
      flight = { from, to: next.edges, start: performance.now(), duration };
      const path = { from, to: next.edges };
      const frames = Array.from({ length: 41 }, (_, i) => place(next, between(path, i / 40)));
      const mine = flight;
      els.forEach((piece, p) => {
        const animation = piece.animate(
          frames.map((frame) => ({ transform: frame[p] ?? "none" })),
          { duration, easing: "linear" },
        );
        if (p === 0) animation.onfinish = () => {
          if (flight === mine) flight = undefined;
        };
      });
    };

    const replace = () => {
      if (current !== null) go.current?.(current, false);
      box.toggleAttribute("data-glide-ready", true);
    };
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const el = (event.target as Element | null)?.closest<HTMLElement>("[data-glide]");
      const key = el?.dataset.glide;
      if (key === undefined || key === current) return;
      wanted.current = key;
      clearTimeout(giveUp);
      // If the change never happens, the marker goes back to where the page really is.
      giveUp = setTimeout(() => {
        if (wanted.current === null) return;
        wanted.current = null;
        go.current?.(latest.current, true);
      }, 6000);
      go.current?.(key, true);
    };
    // Capture: the pill must leave before the router handles the same click.
    box.addEventListener("click", onClick, true);
    const resized = new ResizeObserver(() => {
      if (!flight) replace();
    });
    resized.observe(box);
    void document.fonts.ready.then(replace);
    return () => {
      clearTimeout(giveUp);
      box.removeEventListener("click", onClick, true);
      resized.disconnect();
      box.removeAttribute("data-glide-ready");
      go.current = undefined;
    };
  }, [axis]);

  const first = useRef(true);
  useEffect(() => {
    latest.current = active;
    if (wanted.current !== null && wanted.current !== active) return;
    wanted.current = null;
    go.current?.(active, !first.current);
    first.current = false;
  }, [active, axis]);

  return (
    <>
      <span ref={near} className="glide-piece" aria-hidden="true" />
      <span ref={middle} className="glide-piece" aria-hidden="true" />
      <span ref={far} className="glide-piece" aria-hidden="true" />
    </>
  );
}
