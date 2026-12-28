import { Pop } from "@/components/motion/Pop";
import { StampMark } from "@/components/stamp/StampMark";
import styles from "./sections.module.css";

const STEPS = [
  { title: "Create your account", text: "Choose a username and a password, then confirm your email." },
  {
    title: "Name your courses",
    text: "Names are enough to start. Add weights and class times when you have them. You can skip any part of the setup.",
  },
  { title: "Open Today", text: "Your classes, what is due next and any warnings, on one page." },
];

/** Three steps in an open drawer, each number struck by a stamp as it scrolls in. */
export function Steps() {
  return (
    <section id="how" tabIndex={-1} aria-labelledby="how-title" className={`${styles.how} mat-sunken`}>
      <Pop kind="rise">
        <h2 id="how-title">Three steps to your first card</h2>
      </Pop>
      <Pop as="ol" kind="rise" group className={styles.steps}>
        {STEPS.map(({ title, text }, i) => (
          <li key={title}>
            <span className={styles.number}>
              <StampMark size="l" animate={false}>
                {String(i + 1)}
              </StampMark>
            </span>
            <h3>{title}</h3>
            <p>{text}</p>
          </li>
        ))}
      </Pop>
    </section>
  );
}
