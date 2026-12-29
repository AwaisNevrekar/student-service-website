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
      {
        resolve: { alias },
        // Some try every case there is: 2 seconds on a quiet computer, more than the usual limit of 5 on a busy one.
        test: { name: "unit", include: ["tests/unit/**/*.test.ts"], environment: "node", testTimeout: 30_000 },
      },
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
          // `npm test` runs unit, http and browser in this order. Each has its own number of workers.
          sequence: { groupOrder: 1 },
          env: testServer ? { APP_ORIGIN: testServer } : {},
        },
      },
      {
        resolve: { alias },
        test: {
          name: "browser",
          include: ["tests/browser/**/*.test.ts"],
          environment: "node",
          globalSetup: ["tests/support/http-global-setup.ts"],
          testTimeout: 120_000,
          hookTimeout: 60_000,
          expect: { poll: { timeout: 10_000 } },
          // Each file opens its own Chrome.
          maxWorkers: 2,
          // After `http` when both run in one command: they use the same ports.
          sequence: { groupOrder: 2 },
          env: testServer ? { APP_ORIGIN: testServer } : {},
        },
      },
    ],
  },
});
