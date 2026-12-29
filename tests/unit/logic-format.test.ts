import { describe, expect, it } from "vitest";
import { browserDate } from "@/lib/client/today";
import { decimal, rounded } from "@/lib/logic/format";

describe("decimal", () => {
  it("writes what Intl writes, for every value a grade can take", () => {
    const values = [0, 0.05, 0.5, 1.005, 9.95, 12.345, 66.7, 89.95, 99.95, 100, 999.99, 1000, 12345.678, 1234567, -3.2, -1200];
    for (let i = 0; i <= 10_000; i += 1) values.push(i / 100);
    for (const decimals of [0, 1, 2]) {
      const intl = new Intl.NumberFormat("en", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
      const wrong = values.filter((value) => decimal(value, decimals) !== intl.format(value));
      expect(wrong, `${decimals} decimals`).toEqual([]);
    }
  });

  it("never writes minus zero", () => {
    expect(decimal(-0.04)).toBe("0.0");
  });
});

describe("rounded", () => {
  it("rounds half up and drops binary noise", () => {
    expect([rounded(9.95), rounded(1.005, 2), rounded(13.333), rounded(20), rounded(1e-9)]).toEqual([10, 1.01, 13.3, 20, 0]);
  });
});

describe("browserDate", () => {
  it("is the local date, with leading zeros", () => {
    expect(browserDate(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
    expect(browserDate(new Date(2026, 11, 31, 0, 0))).toBe("2026-12-31");
  });
});
