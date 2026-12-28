import Link from "next/link";
import type { ReactNode } from "react";
import styles from "@/components/auth/auth.module.css";
import { Stage } from "@/components/auth/Stage";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { BRAND } from "@/lib/brand";
import { localDate } from "@/lib/logic";

/** The pages before sign in. The stamp and the card stay in place while the pages change. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    // The product's home zone. The browser rolls the bands on when the visitor is already in another day.
    <Stage serverDate={localDate(new Date(), "Asia/Dubai")}>
      <div className={styles.pile}>
        <div className={`${styles.sheet} mat-card`}>
          <header className={styles.top}>
            <Link href="/" className={styles.brand}>
              {BRAND}
            </Link>
            <ThemeToggle />
          </header>
          <main id="main" tabIndex={-1} className={styles.main}>
            {children}
          </main>
        </div>
      </div>
    </Stage>
  );
}
