import { BookOpen } from "lucide-react";
import { BandNumber } from "@/components/stamp/BandNumber";
import { Button } from "@/components/ui/Button";
import styles from "./course.module.css";

/**
 * The 404 card, inside the frame of the app, so the navigation stays. The same for an id that never was and for a
 * course of another student: nobody learns that it exists.
 */
export function MissingCourse() {
  return (
    <div className={`${styles.missing} mat-card raise-l`}>
      <div className={`${styles.missingNumber} enter-settle`}>
        <BandNumber digits="404" />
      </div>
      <div className={`${styles.missingText} enter-rise enter-1`}>
        <h1 tabIndex={-1}>We could not find this course.</h1>
        <p>It may have been deleted.</p>
        <Button href="/courses" variant="accent" size="l" iconStart={<BookOpen />}>
          See all courses
        </Button>
      </div>
    </div>
  );
}
