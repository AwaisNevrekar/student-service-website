"use client";

import { useEffect, useState } from "react";
import { GlidePill } from "@/components/motion/GlidePill";
import styles from "./settings.module.css";

export interface Section {
  id: string;
  title: string;
}

/** The section names beside the page on wide screens. The marker follows the reading. */
export function SectionList({ sections }: { sections: readonly Section[] }) {
  const [current, setCurrent] = useState(sections[0]?.id ?? "");

  useEffect(() => {
    const places = sections.map(({ id }) => document.getElementById(id)).filter((place) => place !== null);
    const find = () => {
      // The last heading above the upper third is the one being read; at the very end it is the last section.
      const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
      const read = places.filter((place) => place.getBoundingClientRect().top < innerHeight / 3).at(-1) ?? places[0];
      const target = places.find((place) => `#${place.id}` === location.hash);
      setCurrent((atEnd ? (target ?? places.at(-1)) : read)?.id ?? "");
    };
    const watch = new IntersectionObserver(find, { rootMargin: "0px 0px -66% 0px", threshold: [0, 0.25, 0.5, 0.75, 1] });
    for (const place of places) watch.observe(place);
    addEventListener("scrollend", find);
    return () => {
      watch.disconnect();
      removeEventListener("scrollend", find);
    };
  }, [sections]);

  return (
    <nav aria-label="Settings" className={styles.names}>
      <GlidePill active={current} axis="y" />
      {sections.map(({ id, title }) => (
        <a key={id} href={`#${id}`} data-glide={id} aria-current={id === current ? "true" : undefined} onClick={() => setCurrent(id)}>
          {title}
        </a>
      ))}
    </nav>
  );
}
