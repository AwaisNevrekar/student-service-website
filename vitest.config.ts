import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Forward slashes, because a Windows path ending in a backslash breaks the alias.
const root = fileURLToPath(new URL("./", import.meta.url)).replaceAll("\\", "/").replace(/\/$/, "");
const alias = {
  "@": root,
  // `server-only` throws outside a React server bundle; unit tests import server modules directly.
  "server-only": fileURLToPath(new URL("./tests/support/server-only.ts", import.meta.url)),
};

// Some tests call a route inside the test process, where `Origin` is checked against this value.
const testServer = process.env.TEST_SERVER;

export default defineConfig({
  test: {
    projects: [
      { resolve: { alias }, test: { name: "unit", include: ["tests/unit/**/*.test.ts"], environment: "node" } },
      {
        resolve: { alias },
        test: {
          name: "http",
          include: ["tests/http/**/*.test.ts"],
          environment: "node",
          globalSetup: ["tests/support/http-global-setup.ts"],
          testTimeout: 30_000,
          hookTimeout: 60_000,
          maxWorkers: 4,
          env: testServer ? { APP_ORIGIN: testServer } : {},
        },
      },
    ],
  },
});
