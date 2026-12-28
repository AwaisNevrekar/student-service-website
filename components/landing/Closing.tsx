import { ClosingCard } from "./ClosingCard";
import styles from "./closing.module.css";
import { StartButton } from "./StartButton";

/** The last moment of the page: a bound cloth cover, and the stamp, larger than before, coming down once more. */
export function Closing({ serverDate, signedIn }: { serverDate: string; signedIn: boolean }) {
  return (
    <section aria-labelledby="closing-title" data-theme="dark" className={`${styles.closing} mat-cloth`}>
      <div className={styles.words}>
        <h2 id="closing-title">What is your next due date?</h2>
        <p>Put it on a card today.</p>
        <StartButton signedIn={signedIn} />
      </div>
      <ClosingCard serverDate={serverDate} />
    </section>
  );
}
