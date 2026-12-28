import { parseOptions } from "@node-rs/argon2";
import { describe, expect, it, vi } from "vitest";
import * as argon2 from "@node-rs/argon2";
import { hashPassword, passwordProblem, verifyPassword } from "@/lib/auth/password";

vi.mock("@node-rs/argon2", { spy: true });

const identity = { username: "sara_k", email: "sara.khalid@example.com" };
const ARGON2ID = 2;
const COST = { algorithm: ARGON2ID, memoryCost: 19456, timeCost: 2, parallelism: 1 };

describe("password hashing", () => {
  it("uses argon2id with the contract's costs and a new salt each time", async () => {
    const [first, second] = await Promise.all([hashPassword("violet kettle orbit"), hashPassword("violet kettle orbit")]);
    expect(parseOptions(first)).toMatchObject(COST);
    expect(first).not.toBe(second);
    expect(await verifyPassword(first, "violet kettle orbit")).toBe(true);
    expect(await verifyPassword(first, "violet kettle orbiT")).toBe(false);
  });

  it("does the same work for an unknown user, and says no", async () => {
    vi.mocked(argon2.verify).mockClear();
    expect(await verifyPassword(null, "violet kettle orbit")).toBe(false);
    const [dummyHash] = vi.mocked(argon2.verify).mock.calls[0] ?? [];
    expect(parseOptions(String(dummyHash))).toMatchObject(COST);
  });

  it("accepts the same characters in another Unicode form", async () => {
    const stored = await hashPassword("caf\u00e9 lantern river");
    expect(await verifyPassword(stored, "cafe\u0301 lantern river")).toBe(true);
  });
});

describe("password policy", () => {
  it.each(["violet kettle orbit", "kd83jfkw92mx", "x9$Lq2!vRt7z", "my cat eats rice daily"])("accepts %s", (password) => {
    expect(passwordProblem(password, identity)).toBeNull();
  });

  it.each([
    "unbelievable",
    "administrator",
    "1qaz2wsx3edc",
    "123456789012",
    "Password1234",
    "Password123!",
    "P@ssw0rd1234",
    "Qwerty123456!",
    "iloveyou1234",
    "aaaaaaaaaaaa",
    "footballfootball",
  ])("refuses the common password %s", (password) => {
    expect(passwordProblem(password, identity)).toMatch(/too easy to guess/);
  });

  it.each(["sara_k123456", "Sara.Khalid2026", "sarakhalid12", "sara.khalid@example.com"])(
    "refuses %s, built from the username or email",
    (password) => {
      expect(passwordProblem(password, identity)).not.toBeNull();
    },
  );

  it("does not refuse a strong password that happens to contain the name", () => {
    expect(passwordProblem("sara violet kettle orbit", identity)).toBeNull();
  });

  it("checks the length", () => {
    expect(passwordProblem("k8$fQz!pW2v", identity)).toMatch(/at least 12/);
    expect(passwordProblem("violet kettle ".repeat(10), identity)).toMatch(/at most 128/);
  });
});
