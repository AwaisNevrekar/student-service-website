import { defineConfig } from "drizzle-kit";

// Used by `npm run db:generate` only, which reads the schema and needs no database.
export default defineConfig({
  dialect: "postgresql",
  schema: "./db/schema.ts",
  out: "./db/migrations",
  casing: "snake_case",
});
