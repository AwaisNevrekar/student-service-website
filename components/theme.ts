/** Shared by the root layout (server) and the theme switch (browser). */
export type Theme = "light" | "dark";

/** Readable and not sensitive. Missing means: follow the system. See docs/CONTRACT.md section 5. */
export const THEME_COOKIE = "theme";

/** The `--bg` of each theme, for the browser's own bars. A meta tag cannot read a CSS token. */
export const THEME_COLOR: Record<Theme, string> = { light: "#dfe4ec", dark: "#260d24" };

export function readTheme(value: string | undefined): Theme | undefined {
  return value === "light" || value === "dark" ? value : undefined;
}
