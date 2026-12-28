import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // User content must never reach the DOM as raw HTML (MASTER_PROMPT Part 1).
      "react/no-danger": "error",
      // The CSP blocks inline style attributes in server-rendered HTML. Use classes,
      // data attributes, SVG attributes, or set CSS variables through a ref.
      "react/forbid-dom-props": ["error", { forbid: ["style"] }],
      "@typescript-eslint/no-explicit-any": "error",
      "no-console": ["error", { allow: [] }],
    },
  },
  { files: ["scripts/**", "tests/**"], rules: { "no-console": "off" } },
  globalIgnores([".next/**", ".dev/**", "next-env.d.ts", "docs/**", "design skill awais nevrekar/**"]),
]);
