import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { readTheme, THEME_COLOR, THEME_COOKIE } from "@/components/theme";
import { BRAND } from "@/lib/brand";
import { fontClasses } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: `${BRAND} | A planner for university students`, template: `%s | ${BRAND}` },
  description: "Keep your deadlines, grades, attendance and university activities in one place.",
  applicationName: BRAND,
  formatDetection: { telephone: false, date: false, address: false, email: false },
};

async function chosenTheme() {
  return readTheme((await cookies()).get(THEME_COOKIE)?.value);
}

export async function generateViewport(): Promise<Viewport> {
  const theme = await chosenTheme();
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor: theme
      ? THEME_COLOR[theme]
      : [
          { media: "(prefers-color-scheme: light)", color: THEME_COLOR.light },
          { media: "(prefers-color-scheme: dark)", color: THEME_COLOR.dark },
        ],
  };
}

/**
 * The theme is settled here, on the server, from a cookie: no flash and no inline script. With no
 * cookie the attribute is left out and the CSS follows the system.
 *
 * Every page or section layout below provides one `<main id="main" tabIndex={-1}>`, which is
 * where the skip link lands.
 */
export default async function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme={await chosenTheme()} className={`${fontClasses} mat-page`}>
      <body>
        <a href="#main" className="skip-link">
          Skip to the page
        </a>
        {children}
      </body>
    </html>
  );
}
