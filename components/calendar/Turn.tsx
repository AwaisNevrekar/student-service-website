"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cx } from "@/components/ui/cx";
import styles from "./turn.module.css";

/** Where one card lies, seen from another: earlier or later in the pile, or one step out of or into the detail. */
type Place = "past" | "future" | "outer" | "inner";
type Rank = { level: number; order: string };
type Card = Rank & { id: string; node: ReactNode; from: Place | null };

export type TurnProps = Rank & {
  /** Names what is on the card. Another id turns the card. */
  id: string;
  children: ReactNode;
  /** `pile`: whole cards. `band`: a line of text that rolls like a band of the date stamp. */
  look: "pile" | "band";
  className?: string;
};

const seenFrom = (card: Rank, other: Rank): Place =>
  card.level !== other.level ? (card.level < other.level ? "outer" : "inner") : card.order < other.order ? "past" : "future";

/** Earlier cards lie on top, so the order in the page never changes and a card that comes back keeps its element. */
const topLast = (a: Card, b: Card): number => b.level - a.level || (a.order < b.order ? 1 : -1);

const GONE_MS = 700;

/**
 * Shows one card at a time, and the ones that are on their way out. Which way a card moves follows from the dates:
 * the past goes off to the left, the future lies underneath. Everything is a CSS transition on `data-place`, so a
 * card that is called back half way turns round where it is.
 */
export function Turn({ id, level, order, children, look, className }: TurnProps) {
  const [{ current, cards }, setState] = useState<{ current: string; cards: Card[] }>(() => ({
    current: id,
    cards: [{ id, level, order, node: children, from: null }],
  }));

  const mine = cards.find((card) => card.id === id);
  if (current !== id || mine?.node !== children) {
    const before = cards.find((card) => card.id === current);
    const card: Card = { id, level, order, node: children, from: mine?.from ?? (before ? seenFrom({ level, order }, before) : null) };
    const others = cards.filter((one) => one.id !== id);
    // Turning fast leaves a few cards in the air. More than two would only be work for the browser.
    const leaving = current === id ? others : [...others.filter((one) => one.id !== current).slice(-1), ...others.filter((one) => one.id === current)];
    setState({ current: id, cards: [...leaving, card].sort(topLast) });
  }

  useEffect(() => {
    if (cards.length === 1) return;
    const timer = setTimeout(() => {
      setState((old) => ({ ...old, cards: old.cards.filter((card) => card.id === old.current) }));
    }, GONE_MS);
    return () => clearTimeout(timer);
  }, [current, cards.length]); // counted again from every turn

  const here = { level, order };
  return (
    <div className={cx(styles.turn, styles[look], className)}>
      {cards.map((card) =>
        card.id === id ? (
          <div key={card.id} className={styles.card} data-place="here" data-from={card.from ?? undefined}>
            {card.node}
          </div>
        ) : (
          <div key={card.id} className={styles.card} data-place={seenFrom(card, here)} aria-hidden="true" inert>
            {card.node}
          </div>
        ),
      )}
    </div>
  );
}
