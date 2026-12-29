"use client";

import styles from "@/components/courses/courses.module.css";
import { ListHeading } from "@/components/courses/ListHeading";
import { TryAgain } from "@/components/shell/TryAgain";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/States";
import { useAddress } from "@/lib/client/address";

export default function CoursesError({ retry }: { error: unknown; retry: () => void }) {
  const archived = useAddress().get("archived") === "1";
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <ListHeading archived={archived} />
      </header>
      <Card raise="m" pad="none" stack className="enter-rise enter-1">
        <ErrorState title="We could not load your courses." actions={<TryAgain retry={retry} />}>
          <p>Check your connection and try again.</p>
        </ErrorState>
      </Card>
    </div>
  );
}
