import localFont from "next/font/local";

/**
 * Both are SIL Open Font License 1.1 (licences next to the files), Latin subset, served from this
 * site. `styles/tokens.css` puts them in `--font-display` and `--font-text`. The adjusted fallbacks
 * keep the layout still while they load.
 */

/**
 * Besley's own box is 1.675em high, so a highlighted word would cover the line above it. These values fit
 * the letters. "Besley Fallback" in `styles/base.css` has the same box.
 *
 * The file is Besley's Latin subset without its tabular figures (`tnum`), whose zero is much thinner than the other
 * digits. So `tabular-nums` changes nothing in this font, and "80%" looks right everywhere.
 */
const display = localFont({
  src: "./fonts/besley-latin-wght-normal.woff2",
  weight: "400 900",
  display: "swap",
  variable: "--font-besley",
  adjustFontFallback: false,
  fallback: ["Besley Fallback"],
  declarations: [
    { prop: "ascent-override", value: "84%" },
    { prop: "descent-override", value: "22%" },
    { prop: "line-gap-override", value: "0%" },
  ],
});

const text = localFont({
  src: "./fonts/libre-franklin-latin-wght-normal.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-franklin",
  adjustFontFallback: "Arial",
});

export const fontClasses = `${display.variable} ${text.variable}`;
