"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { prefersReducedMotion } from "@/components/motion/media";

const EASE = "cubic-bezier(0.32, 0.72, 0, 1)"; // --ease-drawer, which an animation from a script cannot read
const OPEN_MS = 520;
const CLOSE_MS = 380;

type Move = { from: number; to: number; parts: Animation[] };

/**
 * Cards that stand behind one another, and open. The cards in front slide off the one that opens, and over the one
 * that closes, so only `transform` moves; the last one, with nothing in front, is uncovered by a clip. A press half
 * way turns it round. Mark each card with `data-fold={key}` and the part that folds away with `data-fold-body`.
 */
export function useFolds<Key extends string>(first: readonly Key[]) {
  const [open, setOpen] = useState<ReadonlySet<Key>>(new Set(first));
  const list = useRef<HTMLUListElement>(null);
  const moves = useRef(new Map<Key, Move>());

  const set = (key: Key, isOpen: boolean) =>
    setOpen((old) => {
      const next = new Set(old);
      if (isOpen) next.add(key);
      else next.delete(key);
      return next;
    });

  const toggle = (key: Key) => {
    const running = moves.current.get(key);
    const opening = running ? running.to !== 0 : !open.has(key);
    if (prefersReducedMotion()) {
      set(key, opening);
      return;
    }
    if (opening && !running) flushSync(() => set(key, true));
    const cards = [...(list.current?.children ?? [])] as HTMLElement[];
    const at = cards.findIndex((card) => card.dataset.fold === key);
    const body = cards[at]?.querySelector<HTMLElement>("[data-fold-body]");
    if (!body) return;
    // For the arrow, which turns with the press and not when the card has arrived.
    cards[at]?.toggleAttribute("data-closing", !opening);

    const height = body.offsetHeight;
    // The progress already has the easing in it.
    const done = running?.parts[0]?.effect?.getComputedTiming().progress ?? 1;
    const from = running ? running.from + (running.to - running.from) * done : opening ? -height : 0;
    const to = opening ? 0 : -height;
    for (const part of running?.parts ?? []) part.cancel();

    const inFront = cards.slice(at + 1);
    // `add`, because two cards can be on the move at the same time.
    const how: KeyframeAnimationOptions = { duration: opening ? OPEN_MS : CLOSE_MS, easing: EASE, fill: "forwards", composite: "add" };
    const parts =
      inFront.length > 0
        ? inFront.map((card) => card.animate({ transform: [`translateY(${from}px)`, `translateY(${to}px)`] }, how))
        : body.parentElement
          ? [
              body.parentElement.animate(
                { clipPath: [`inset(-3rem -3rem ${-from}px -3rem)`, `inset(-3rem -3rem ${opening ? "-3rem" : `${height}px`} -3rem)`] },
                { ...how, composite: "replace" },
              ),
            ]
          : [];
    const move: Move = { from, to, parts };
    moves.current.set(key, move);
    const [lead] = parts;
    if (!lead) return;
    lead.onfinish = () => {
      if (moves.current.get(key) !== move) return; // a newer press took over
      moves.current.delete(key);
      if (!opening) flushSync(() => set(key, false));
      cards[at]?.removeAttribute("data-closing");
      for (const part of parts) part.cancel();
    };
  };

  return { list, open, toggle, show: (key: Key) => set(key, true) };
}
