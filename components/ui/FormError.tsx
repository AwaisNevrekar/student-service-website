import { TriangleAlert } from "lucide-react";
import type { ApiFailure } from "@/lib/client/api";
import styles from "./fields.module.css";

/**
 * The message above the button that was pressed. Shows nothing when there is no error, or when the fields
 * already show it. Focus the first field with an error yourself.
 */
export function FormError({ error }: { error: ApiFailure | null | undefined }) {
  const shown = error && error.code !== "aborted" && Object.keys(error.fields).length === 0 ? error : null;
  return (
    <div role="alert" className={shown ? styles.alert : undefined}>
      {shown ? (
        <>
          <TriangleAlert aria-hidden="true" />
          <p>
            {shown.message}{" "}
            {shown.code === "unauthenticated" ? (
              <a href="/login" target="_blank" rel="noopener" className="link">
                Sign in in a new tab
              </a>
            ) : null}
            {shown.code === "csrf_invalid" ? (
              <button type="button" className="link" onClick={() => location.reload()}>
                Refresh
              </button>
            ) : null}
          </p>
        </>
      ) : null}
    </div>
  );
}
