import { TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "./cx";
import styles from "./surface.module.css";

export type SkeletonProps = {
  /** `line` follows the font size of its place, `block` and `round` take their size from classes. */
  shape?: "line" | "block" | "round";
  /** Give it the size of what will replace it, for example `w-2/3` or `h-24 w-full`. */
  className?: string;
};

/** Appears after 200 ms, so a quick load never flashes it. Put a group inside `Loading`. */
export function Skeleton({ shape = "line", className }: SkeletonProps) {
  return (
    <span
      aria-hidden="true"
      className={cx(styles.bone, shape === "line" ? styles.boneLine : shape === "round" ? styles.boneRound : styles.boneBlock, className)}
    />
  );
}

/** Goes round a page's skeletons, usually in `loading.tsx`. `label` is read out: "Loading your day". */
export function Loading({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={className}>
      <p className="sr-only" role="status">
        {label}
      </p>
      {children}
    </div>
  );
}

export type StateProps = {
  title: string;
  /** Say honestly what will appear here, or what went wrong. */
  children?: ReactNode;
  /** One or two buttons. */
  actions?: ReactNode;
  icon?: ReactNode;
  /** Heading level inside the page. 1 when it stands in the place of the whole page. */
  level?: 1 | 2 | 3;
  className?: string;
};

function State({ title, children, actions, icon, level = 2, className, live }: StateProps & { live?: boolean }) {
  const Heading = `h${level}` as const;
  return (
    <div className={cx(styles.state, className)} role={live ? "alert" : undefined}>
      {icon ? (
        <span className={cx(styles.stateArt, "mat-card raise-m")} aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <Heading className="text-xl" tabIndex={level === 1 ? -1 : undefined}>
        {title}
      </Heading>
      {children ? <div className={styles.stateBody}>{children}</div> : null}
      {actions ? <div className={styles.stateActions}>{actions}</div> : null}
    </div>
  );
}

/** Nothing here yet. */
export function EmptyState(props: StateProps) {
  return <State {...props} />;
}

/** Something failed. Put a "Try again" button in `actions`. */
export function ErrorState({ icon = <TriangleAlert />, ...props }: StateProps) {
  return <State {...props} icon={icon} live />;
}
