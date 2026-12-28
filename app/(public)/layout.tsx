import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Bar } from "@/components/landing/Bar";
import { Footer } from "@/components/landing/Footer";
import styles from "@/components/landing/frame.module.css";
import { hasSession } from "@/components/landing/visitor";
import { env } from "@/lib/env";

/** Addresses of a page are built from the server's own setting, never from the request. */
export function generateMetadata(): Metadata {
  return { metadataBase: new URL(env().APP_ORIGIN) };
}

export default async function PublicLayout({ children }: { children: ReactNode }) {
  const signedIn = await hasSession();
  return (
    <div className={styles.site}>
      <Bar signedIn={signedIn} />
      {children}
      <Footer signedIn={signedIn} />
    </div>
  );
}
