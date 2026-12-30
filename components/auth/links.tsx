import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import styles from "./auth.module.css";

/** Beside a form with typed text: Back would bring the form without it. The arrow says that a new tab opens. */
export function NewTabLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} target="_blank" rel="noopener" prefetch={false} className={`link ${styles.newTab}`}>
      {children}
      <ExternalLink aria-hidden="true" />
      <span className="sr-only"> (opens in a new tab)</span>
    </Link>
  );
}

/** A quiet link under the form, or the main button once there is nothing left to do here. */
export function BackToSignIn({ accent }: { accent: boolean }) {
  if (accent) {
    return (
      <Button href="/login" variant="accent" size="l" block>
        Back to sign in
      </Button>
    );
  }
  return (
    <p className={styles.foot}>
      <span>
        <Link href="/login" className="link">
          Back to sign in
        </Link>
      </span>
    </p>
  );
}
