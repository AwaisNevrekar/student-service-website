import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { HeroCard } from "./HeroCard";
import styles from "./hero.module.css";
import { StartButton } from "./StartButton";

export function Hero({ serverDate, signedIn }: { serverDate: string; signedIn: boolean }) {
  return (
    <div className={styles.hero}>
      <h1 className={`${styles.title} enter-settle`}>
        Every date, grade and class on <mark>one card</mark>
      </h1>
      <div className={styles.lead}>
        <p>A planner for university students. Open it and see what is next.</p>
        <div className={styles.actions}>
          <StartButton signedIn={signedIn} />
          <Button href="#how" variant="ghost" size="l" iconEnd={<ArrowRight />} className={styles.second}>
            See how it works
          </Button>
        </div>
      </div>
      <HeroCard serverDate={serverDate} />
    </div>
  );
}
