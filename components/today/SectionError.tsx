"use client";

import { RotateCw, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/Button";
import styles from "./today.module.css";

/** One section failed. The rest of the page stays. */
export function SectionError({ thing }: { thing: string }) {
  const router = useRouter();
  const [trying, start] = useTransition();
  return (
    <div role="alert" className={styles.trouble}>
      <TriangleAlert aria-hidden="true" />
      <div>
        <p className={styles.title}>We could not load your {thing}.</p>
        <p>Check your connection and try again.</p>
      </div>
      <Button size="s" iconStart={<RotateCw />} state={trying ? "loading" : "idle"} onClick={() => start(() => router.refresh())}>
        Try again
      </Button>
    </div>
  );
}
