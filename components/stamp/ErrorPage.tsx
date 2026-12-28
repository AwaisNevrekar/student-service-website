"use client";

import { RotateCw } from "lucide-react";
import { useEffect } from "react";
import { BRAND } from "@/lib/brand";
import { Button } from "../ui/Button";
import { StampPage } from "./StampPage";

export const ERROR_TITLE = `Something went wrong | ${BRAND}`;

export type ErrorPageProps = { error: unknown; retry: () => void };

/** What `app/error.tsx` and `app/global-error.tsx` both show. Never prints the error or its code:
    the details are in the server log. */
export function ErrorPage({ retry }: ErrorPageProps) {
  // The failed page has already set its own title in the head, so this replaces it while the error shows.
  useEffect(() => {
    const before = document.title;
    document.title = ERROR_TITLE;
    return () => {
      if (document.title === ERROR_TITLE) document.title = before;
    };
  }, []);
  return (
    <StampPage
      digits="---"
      title="Something went wrong"
      actions={
        <Button variant="accent" size="l" iconStart={<RotateCw />} onClick={() => retry()} className="w-full md:w-auto">
          Try again
        </Button>
      }
      links={
        // A full load on purpose: it starts the app afresh.
        // eslint-disable-next-line @next/next/no-html-link-for-pages
        <a href="/" className="link">
          Go to the home page
        </a>
      }
    >
      <p>The problem is on our side. Try again. If it happens again, wait a few minutes.</p>
    </StampPage>
  );
}
