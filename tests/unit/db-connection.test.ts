import { afterEach, describe, expect, it, vi } from "vitest";
import { Client } from "pg";
import { connectionTo } from "@/lib/db-connection";

const CA = "-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----\n";
const ADDRESS = "postgres://app_role.project:p%40ss%2Fword@db.example.com:6543/postgres";

/** What the driver itself ends up with, after it has read the address. Nothing is contacted. */
function asTheDriverReadsIt(address: string, ca?: string) {
  const client = new Client(connectionTo(address, ca)) as unknown as {
    ssl: unknown;
    host: string;
    port: number;
    user: string;
    database: string;
    connectionParameters: { password?: string };
  };
  return client;
}

describe("the connection to the database", () => {
  it.each(["", "?sslmode=require", "?sslmode=verify-full", "?sslmode=no-verify", "?sslrootcert=nothing.crt&sslmode=disable"])(
    "checks the server against our certificate, whatever the address ends with: %s",
    (query) => {
      expect(asTheDriverReadsIt(ADDRESS + query, CA).ssl).toEqual({ ca: CA, rejectUnauthorized: true });
    },
  );

  it("keeps the rest of the address as it was", () => {
    const { connectionString } = connectionTo(`${ADDRESS}?sslmode=verify-full&application_name=app`, CA);
    expect(connectionString).toBe(`${ADDRESS}?application_name=app`);
    const { host, port, user, database } = asTheDriverReadsIt(connectionString, CA);
    expect({ host, port, user, database }).toEqual({
      host: "db.example.com",
      port: 6543,
      user: "app_role.project",
      database: "postgres",
    });
  });

  it("leaves the address alone when there is no certificate", () => {
    expect(connectionTo(`${ADDRESS}?sslmode=verify-full`)).toEqual({ connectionString: `${ADDRESS}?sslmode=verify-full` });
  });
});

describe("the settings", () => {
  const complete = {
    APP_ORIGIN: "https://example.com",
    DATABASE_URL: `${ADDRESS}?sslmode=verify-full`,
    UPSTASH_REDIS_REST_URL: "https://redis.example.com",
    UPSTASH_REDIS_REST_TOKEN: "token",
    RESEND_API_KEY: "key",
    EMAIL_FROM: "App <hello@example.com>",
    EMAIL_MONTHLY_CAP: "3000",
    CSRF_SECRET: "c".repeat(32),
    CRON_SECRET: "d".repeat(32),
  };
  const optional = { DATABASE_CA: "", EMAIL_DAILY_CAP: "", RESEND_API_URL: "", PWNED_PASSWORDS_URL: "" };

  async function read(changed: Record<string, string> = {}) {
    for (const [name, value] of Object.entries({ ...complete, ...optional, ...changed })) vi.stubEnv(name, value);
    vi.resetModules();
    return (await import("@/lib/env")).env();
  }

  afterEach(() => vi.unstubAllEnvs());

  it("needs none of the optional ones", async () => {
    const settings = await read();
    expect(settings.EMAIL_DAILY_CAP).toBe(100);
    expect(settings.EMAIL_MONTHLY_CAP).toBe(3000);
    expect(settings.PWNED_PASSWORDS_URL).toBe("https://api.pwnedpasswords.com");
    expect(settings.DATABASE_CA).toBeUndefined();
  });

  it("reads a certificate with real line breaks or with \\n written out", async () => {
    expect((await read({ DATABASE_CA: CA })).DATABASE_CA).toBe(CA);
    expect((await read({ DATABASE_CA: CA.replaceAll("\n", "\\n") })).DATABASE_CA).toBe(CA);
  });

  it.each([
    ["DATABASE_CA", "prod-ca-2021.crt"],
    ["EMAIL_DAILY_CAP", "a hundred"],
    ["EMAIL_DAILY_CAP", "-1"],
    ["PWNED_PASSWORDS_URL", "http://passwords.example.com"],
    ["DATABASE_URL", ADDRESS],
  ])("refuses a wrong %s and never repeats its value", async (name, value) => {
    const error = await read({ [name]: value }).then(
      () => undefined,
      (reason: Error) => reason,
    );
    expect(error?.message).toContain(`${name}: `);
    expect(error?.message).not.toContain(value);
  });
});
