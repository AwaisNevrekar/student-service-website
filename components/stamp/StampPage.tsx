import type { ReactNode } from "react";
import { cx } from "../ui/cx";
import { BandNumber } from "./BandNumber";
import styles from "./StampPage.module.css";

export type StampPageProps = {
  /** Digits for the giant bands, such as "404", or "-" for a band without a number. */
  digits: string;
  title: string;
  children: ReactNode;
  /** Full-width buttons on phones: pass `block` buttons. */
  actions: ReactNode;
  links?: ReactNode;
};

/** The full-screen page behind the 404 and the error page. */
export function StampPage({ digits, title, children, actions, links }: StampPageProps) {
  return (
    <main id="main" tabIndex={-1} className={styles.page}>
      <div className={cx(styles.sheet, "mat-card raise-l")}>
        <div className={cx(styles.number, "enter-settle")}>
          <BandNumber digits={digits} />
        </div>
        <div className={styles.text}>
          <div className={cx(styles.words, "enter-rise enter-1")}>
            <h1 className="text-2xl">{title}</h1>
            <div className={styles.lead}>{children}</div>
          </div>
          <div className={cx(styles.actions, "enter-rise enter-2")}>
            {actions}
            {links ? <div className={styles.links}>{links}</div> : null}
          </div>
        </div>
      </div>
    </main>
  );
}
