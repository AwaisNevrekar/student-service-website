import Link from "next/link";
import { BRAND } from "@/lib/brand";
import styles from "./frame.module.css";
import { PLACES } from "./places";

export function Footer({ signedIn }: { signedIn: boolean }) {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerInner}>
        <p className={styles.footerBrand}>
          <span className="display">{BRAND}</span>
          <span>A planner for university students</span>
        </p>
        <nav aria-label="Footer">
          <ul className={styles.footerLinks}>
            {PLACES.map(({ id, label }) => (
              <li key={id}>
                <Link href={`/#${id}`}>{label}</Link>
              </li>
            ))}
            <li>
              <Link href="/privacy">Privacy</Link>
            </li>
            <li>
              <Link href="/terms">Terms</Link>
            </li>
            {signedIn ? (
              <li>
                <Link href="/dashboard" prefetch={false}>
                  Open {BRAND}
                </Link>
              </li>
            ) : (
              <>
                <li>
                  <Link href="/login" prefetch={false}>
                    Sign in
                  </Link>
                </li>
                <li>
                  <Link href="/signup" prefetch={false}>
                    Create your account
                  </Link>
                </li>
              </>
            )}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
