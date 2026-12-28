import Link from "next/link";
import { Button } from "@/components/ui/Button";
import styles from "./auth.module.css";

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
