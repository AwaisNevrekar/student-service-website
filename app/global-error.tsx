"use client";

import { useEffect } from "react";
import { ERROR_TITLE, ErrorPage, type ErrorPageProps } from "@/components/stamp/ErrorPage";
import { readTheme, THEME_COOKIE } from "@/components/theme";
import { fontClasses } from "./fonts";
import "./globals.css";

/** Replaces the whole document when the root layout itself fails, so it brings its own styles. */
export default function GlobalError(props: ErrorPageProps) {
  useEffect(() => {
    const value = document.cookie.split("; ").find((part) => part.startsWith(`${THEME_COOKIE}=`));
    const theme = readTheme(value?.slice(THEME_COOKIE.length + 1));
    if (theme) document.documentElement.dataset.theme = theme;
  }, []);
  return (
    <html lang="en" className={`${fontClasses} mat-page`}>
      <body>
        <title>{ERROR_TITLE}</title>
        <ErrorPage {...props} />
      </body>
    </html>
  );
}
