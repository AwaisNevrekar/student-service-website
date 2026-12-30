import { randomBytes } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import * as argon2 from "@node-rs/argon2";
import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { authTokens, sessions, users } from "@/db/schema";
import { resetPassword, sendPasswordChanged, signIn, verifyEmail } from "@/lib/auth/flows";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { deleteAllSessions } from "@/lib/auth/session";
import { issueToken, type TokenPurpose } from "@/lib/auth/tokens";
import { BRAND } from "@/lib/brand";
import { db } from "@/lib/db";
import * as cap from "@/lib/email/cap";
import { mailDate, renderMail } from "@/lib/email/templates/layout";
import { sha256 } from "@/lib/http/crypto";
import { issueCsrfToken } from "@/lib/http/csrf";
import { ApiError } from "@/lib/http/errors";
import { enforceLimits } from "@/lib/http/rate-limit";
import { LEAKED_PASSWORDS } from "@/scripts/dev-passwords";
import { BASE, cleanUp, Client, createUser, emailsTo, PASSWORD, randomIp, type Answer, type Email } from "../support/app";

/** The /api/auth routes over real HTTP. "Inside one request" calls handlers here, to see what HTTP hides. */

const jobs = vi.hoisted(() => [] as { name: string; work: () => Promise<void> }[]);
vi.mock("@/lib/http/background", () => ({
  background: (name: string, work: () => Promise<void>) => void jobs.push({ name, work }),
}));
vi.mock("@/lib/email/cap", { spy: true });
vi.mock("@node-rs/argon2", { spy: true });

const run = randomBytes(4).toString("hex");
const addresses: string[] = [];
let counter = 0;
const newName = () => `s${run}${counter++}`;
const newEmail = () => {
  const address = `${newName()}@example.com`;
  addresses.push(address);
  return address;
};
const NEW_PASSWORD = "seven quiet lanterns drift";
const [LEAKED = ""] = LEAKED_PASSWORDS;
const TOO_EASY = "This password is too easy to guess. Try a few unrelated words.";
const HAS_LEAKED = "This password has appeared in a data leak. Choose another one.";

const signUp = (body: { username?: string; email: string; password?: string; timezone?: string }) =>
  new Client().post("/api/auth/signup", { username: newName(), password: PASSWORD, ...body });
const signInAs = (identifier: string, password = PASSWORD, client = new Client()) =>
  client.post<{ next: string }>("/api/auth/login", { identifier, password });
const confirm = (token: string, password = PASSWORD, client = new Client()) =>
  client.post<{ next: string }>("/api/auth/verify-email", { token, password });
const signedIn = async (client: Client) => (await client.patch("/api/account", {})).status === 200;
const account = async (email: string) => (await db().select().from(users).where(eq(users.emailKey, email)))[0];
const tokenIn = (mail: Email | undefined) => /#token=([\w-]{43})(?=\s|$)/.exec(mail?.text ?? "")?.[1] ?? "no token";
const sessionToken = (client: Client) => client.cookies.get("__Host-session") ?? "";
const withSession = (token: string) => {
  const client = new Client();
  client.cookies.set("__Host-session", token);
  return client;
};
/** Everything a client can see, apart from the clock and the nonce, which is random in every answer. */
const visible = ({ status, text, headers }: Answer) => ({
  status,
  text,
  headers: [...headers]
    .filter(([name]) => name !== "date")
    .map(([name, value]) => [name, value.replace(/'nonce-[^']+'/g, "'nonce'")]),
});
const expireTokens = (userId: string) =>
  db().update(authTokens).set({ expiresAt: sql`now()` }).where(eq(authTokens.userId, userId));
const OK = '{"data":{"ok":true}}';
const NEW_SESSION = expect.stringMatching(/^__Host-session=[\w-]{43}; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000$/);
/** 180 days. */
const NEW_DEVICE = expect.stringMatching(
  /^__Host-device=[\w-]{43}\.[0-9a-f]{64}\.[0-9a-f]{64}; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=15552000$/,
);
const DEAD_LINK = { code: "invalid_input", fields: { token: "This link does not work any more." } };

beforeAll(async () => {
  // Compiles the routes on the dev server, so that no test measures or waits for that.
  const names = ["signup", "login", "logout", "verify-email", "resend-verification", "forgot-password", "reset-password"];
  await Promise.all(names.map((name) => new Client().post(`/api/auth/${name}`)));
  await new Client().patch("/api/account", {});
});
beforeEach(() => {
  jobs.length = 0;
});
afterAll(async () => {
  if (addresses.length > 0) await db().delete(users).where(inArray(users.emailKey, addresses));
  await cleanUp();
});

describe("sign up and confirm", () => {
  it("creates an unconfirmed account, and the emailed link confirms it", async () => {
    const [username, email] = [newName(), newEmail()];
    const answer = await signUp({ username, email: ` ${email} `, timezone: "asia/karachi" });
    expect([answer.status, answer.text]).toEqual([202, OK]);

    const [mail] = await emailsTo(email);
    expect(mail?.subject).toBe(`Confirm your email for ${BRAND}`);
    expect(mail?.text).toContain(`Hello ${username},`);
    const user = await account(email);
    expect(user).toMatchObject({ username, email, emailVerifiedAt: null, onboardedAt: null, timezone: "Asia/Karachi" });
    expect(user?.passwordHash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);

    const client = new Client();
    expect((await signInAs(username, PASSWORD, client)).data).toEqual({ next: "/check-email" });
    const refused = await client.patch("/api/account", {});
    expect([refused.status, refused.error?.code]).toEqual([403, "email_unverified"]);

    expect(mail?.text).toContain("the account is deleted 7 days after sign up");
    const confirmed = await client.post("/api/auth/verify-email", { token: tokenIn(mail), password: PASSWORD });
    expect([confirmed.status, confirmed.text]).toEqual([200, '{"data":{"next":"/welcome"}}']);
    expect((await signInAs(username)).data).toEqual({ next: "/welcome" });
    await client.patch("/api/account", { onboarded: true });
    expect((await signInAs(email)).data).toEqual({ next: "/dashboard" });
  });

  it("answers byte for byte the same for a new, a confirmed and an unconfirmed address", async () => {
    const [confirmed, pending] = [await createUser(), await createUser({ verified: false })];
    const fresh = newEmail();
    const before = await Promise.all([account(confirmed.email), account(pending.email)]);
    const answers = [];
    for (const email of [fresh, confirmed.email, pending.email]) answers.push(await signUp({ email, password: NEW_PASSWORD }));
    expect(visible(answers[1]!)).toEqual(visible(answers[0]!));
    expect(visible(answers[2]!)).toEqual(visible(answers[0]!));

    const [toConfirmed] = await emailsTo(confirmed.email);
    expect(toConfirmed?.subject).toBe(`You already have a ${BRAND} account`);
    expect(toConfirmed?.text).not.toContain("token");
    const [toPending] = await emailsTo(pending.email);
    expect(toPending?.subject).toBe(`Confirm your email for ${BRAND}`);
    // Neither account changed: a second signup cannot put another password on a waiting one.
    expect(await Promise.all([account(confirmed.email), account(pending.email)])).toEqual(before);
    expect((await confirm(tokenIn(toPending))).status).toBe(200);
    expect((await signInAs(pending.email, NEW_PASSWORD)).status).toBe(401);
    expect((await signInAs(pending.email)).status).toBe(200);
    await emailsTo(fresh);
  });

  it("gives a taken username four numbers, also when six students choose it at once", async () => {
    const username = `${newName()}abcdefghijklmnopqrst`.slice(0, 24);
    const emails = Array.from({ length: 6 }, newEmail);
    // Another spelling is the same name.
    const answers = await Promise.all(
      emails.map((email, i) => signUp({ email, username: i % 2 ? username : username.toUpperCase() })),
    );
    expect(new Set(answers.map((answer) => JSON.stringify(visible(answer)))).size).toBe(1);

    const names = await Promise.all(
      emails.map(async (email) => {
        const [mail] = await emailsTo(email);
        const name = (await account(email))!.username;
        if (name.length === 24 && name.toLowerCase() === username.toLowerCase()) {
          expect(mail?.text).toContain(`Hello ${name},`);
        } else {
          expect(name.toLowerCase()).toMatch(new RegExp(`^${username.slice(0, 19)}-\\d{4}$`));
          expect(mail?.subject).toBe(`Confirm your email. Your username is ${name}`);
          expect(mail?.text).toContain(`was not available, so yours is ${name}.`);
        }
        expect((await confirm(tokenIn(mail))).status).toBe(200);
        return name.toLowerCase();
      }),
    );
    expect(new Set(names).size).toBe(6);
    expect(names).toContain(username.toLowerCase());
  });

  it("creates one account when the same address signs up three times at once", async () => {
    const email = newEmail();
    const answers = await Promise.all(Array.from({ length: 5 }, () => signUp({ email })));
    // The limit for one address is 3 an hour.
    expect(answers.map(({ status }) => status).toSorted()).toEqual([202, 202, 202, 429, 429]);
    const mails = await emailsTo(email, 3);
    expect(mails.map((mail) => mail.subject)).toEqual(Array(3).fill(`Confirm your email for ${BRAND}`));
    const user = await account(email);
    expect(await db().$count(users, eq(users.emailKey, email))).toBe(1);
    expect(await db().$count(authTokens, eq(authTokens.userId, user!.id))).toBe(1);
  });

  it("explains each field, and refuses fields it does not know", async () => {
    const fieldsOf = async (body: object) => {
      const answer = await new Client().post("/api/auth/signup", body);
      expect([answer.status, answer.error?.code]).toEqual([400, "invalid_input"]);
      return answer.error?.fields;
    };
    expect(await fieldsOf({})).toEqual({
      username: "Enter a username.",
      email: "Enter your email.",
      password: "Enter a password.",
    });
    expect(await fieldsOf({ username: "1st", email: newName(), password: "short" })).toEqual({
      username: "Start with a letter. Then use only letters, numbers, - and _.",
      email: "Enter a full email address, like name@example.com.",
      password: "Use at least 12 characters.",
    });
    const email = newEmail();
    const valid = { username: newName(), email, password: PASSWORD };
    for (const extra of [{ emailVerifiedAt: "2026-01-01T00:00:00Z" }, { id: crypto.randomUUID() }, { userId: "x" }]) {
      expect(Object.keys((await fieldsOf({ ...valid, ...extra })) ?? {})).toEqual(Object.keys(extra));
    }
    expect(await account(email)).toBeUndefined();
  });

  it("judges a password by what was typed, not by who has an account", async () => {
    const [known, unknown] = [(await createUser()).email, newEmail()];
    for (const [password, problem] of [["Password1234", TOO_EASY], ...LEAKED_PASSWORDS.slice(1).map((leaked) => [leaked, HAS_LEAKED])]) {
      const answers = [];
      for (const email of [known, unknown]) answers.push(await signUp({ username: "sara_khalid", email, password }));
      expect(answers[0]).toMatchObject({ status: 400, error: { code: "invalid_input", fields: { password: problem } } });
      expect(visible(answers[1]!)).toEqual(visible(answers[0]!));
    }
    expect(await account(unknown)).toBeUndefined();
  });
});

describe("sign in and out", () => {
  it("accepts the username or the email in any spelling, and sets a hardened cookie", async () => {
    const user = await createUser();
    for (const identifier of [user.username.toUpperCase(), ` ${user.email.toUpperCase()} `]) {
      const answer = await signInAs(identifier);
      expect([answer.status, answer.text]).toEqual([200, '{"data":{"next":"/dashboard"}}']);
      expect(answer.headers.getSetCookie()).toEqual([NEW_SESSION, NEW_DEVICE]);
    }
  });

  it("answers the same for a wrong password and an unknown username or email", async () => {
    const user = await createUser();
    const answers = [];
    for (const identifier of [user.username, user.email, newName(), `${newName()}@example.com`]) {
      answers.push(await signInAs(identifier, NEW_PASSWORD));
    }
    expect(answers[0]?.status).toBe(401);
    expect(answers[0]?.text).toBe('{"error":{"code":"invalid_credentials","message":"Invalid username or password"}}');
    for (const answer of answers) expect(visible(answer)).toEqual(visible(answers[0]!));
  });

  it("starts a new session at every login and ends the one it replaces", async () => {
    const user = await createUser();
    const old = sessionToken(user.client);
    await signInAs(user.username, PASSWORD, user.client);
    const current = sessionToken(user.client);
    expect(current).not.toBe(old);
    expect([await signedIn(withSession(old)), await signedIn(user.client)]).toEqual([false, true]);
    const rows = await db().select().from(sessions).where(eq(sessions.userId, user.id));
    expect(rows.map((row) => row.tokenHash)).toEqual([sha256(current)]);
    expect(JSON.stringify(rows)).not.toContain(current);
  });

  it("deletes the session on the server at logout", async () => {
    const user = await createUser();
    const token = sessionToken(user.client);
    const answer = await user.client.post("/api/auth/logout");
    expect([answer.status, answer.text]).toEqual([200, OK]);
    expect(answer.headers.getSetCookie()).toEqual([expect.stringMatching(/^__Host-session=; .*Max-Age=0$/)]);
    expect(await db().$count(sessions, eq(sessions.userId, user.id))).toBe(0);
    expect(await signedIn(withSession(token))).toBe(false);
    const again = await withSession(token).post("/api/auth/logout");
    expect([again.status, again.error?.code]).toEqual([401, "unauthenticated"]);
  });

  it.each([
    ["idle", { idleExpiresAt: sql`now() - interval '1 second'` }],
    ["absolute", { idleExpiresAt: sql`now() - interval '1 second'`, absoluteExpiresAt: sql`now() - interval '1 second'` }],
  ])("ends a session at its %s expiry", async (_name, times) => {
    const user = await createUser();
    expect(await signedIn(user.client)).toBe(true);
    await db().update(sessions).set(times).where(eq(sessions.userId, user.id));
    const answer = await user.client.patch("/api/account", {});
    expect([answer.status, answer.error?.code]).toEqual([401, "unauthenticated"]);
  });

  it("does not let a login with the old password outlive a reset at the same moment", async () => {
    const user = await createUser();
    const passwordHash = await hashPassword(NEW_PASSWORD);
    let login: ReturnType<typeof signIn> | undefined;
    await db().transaction(async (tx) => {
      await tx.update(users).set({ passwordHash }).where(eq(users.id, user.id));
      login = signIn(new Request(BASE), { identifier: user.username, password: PASSWORD });
      // The login has checked the old password by now, and waits for this transaction.
      await new Promise((resolve) => setTimeout(resolve, 500));
      await deleteAllSessions(user.id, tx);
    });
    expect(await login).toBeNull();
    expect(await db().$count(sessions, eq(sessions.userId, user.id))).toBe(0);
  });
});

describe("confirming needs the link and the password", () => {
  const REFUSED = {
    status: 401,
    error: {
      code: "invalid_credentials",
      message: "That password does not match this account.",
      fields: { password: "That password does not match this account." },
    },
  };

  it("does not let a stranger take over a student's address by signing up first", async () => {
    const email = newEmail();
    const [strangersPassword, studentsPassword] = ["purple anchors under glass", NEW_PASSWORD];
    const stranger = new Client();
    await signUp({ email, password: strangersPassword });
    await emailsTo(email);
    expect((await signInAs(email, strangersPassword, stranger)).data).toEqual({ next: "/check-email" });
    const strangersSession = sessionToken(stranger);

    // The student signs up with the same address and opens the link with their own password.
    await signUp({ email, password: studentsPassword });
    const token = tokenIn((await emailsTo(email, 2))[1]);
    const student = new Client();
    const refused = await confirm(token, studentsPassword, student);
    expect(refused).toMatchObject(REFUSED);
    expect(refused.headers.getSetCookie()).toEqual([]);
    const waiting = await account(email);
    expect(waiting?.emailVerifiedAt).toBeNull();
    const [link] = await db().select().from(authTokens).where(eq(authTokens.userId, waiting!.id));
    expect(link).toMatchObject({ tokenHash: sha256(token), usedAt: null });

    // Setting a new password proves the address, and shuts the stranger out.
    await student.post("/api/auth/forgot-password", { email });
    const reset = tokenIn((await emailsTo(email, 3))[2]);
    expect((await student.post("/api/auth/reset-password", { token: reset, password: studentsPassword })).status).toBe(200);
    expect((await account(email))?.emailVerifiedAt).toBeInstanceOf(Date);
    expect(await signedIn(withSession(strangersSession))).toBe(false);
    expect(await db().$count(sessions, eq(sessions.userId, waiting!.id))).toBe(0);
    expect((await signInAs(email, strangersPassword)).status).toBe(401);
    expect(await confirm(token, strangersPassword)).toMatchObject({ status: 400, error: DEAD_LINK });
    expect((await signInAs(email, studentsPassword, student)).data).toEqual({ next: "/welcome" });
    expect(await signedIn(student)).toBe(true);
  });

  it("signs in with the right password, and ends every other session", async () => {
    const [user, other] = [await createUser({ verified: false, onboarded: false }), await createUser()];
    const before = sessionToken(user.client);
    await signInAs(user.username);
    // This browser was signed in to another account.
    const answer = await confirm(await issueToken(user.id, "verify_email"), PASSWORD, other.client);
    expect([answer.status, answer.text]).toEqual([200, '{"data":{"next":"/welcome"}}']);
    expect(answer.headers.getSetCookie()).toEqual([NEW_SESSION, NEW_DEVICE]);
    const rows = await db().select().from(sessions).where(eq(sessions.userId, user.id));
    expect(rows.map((row) => row.tokenHash)).toEqual([sha256(sessionToken(other.client))]);
    expect([await signedIn(withSession(before)), await signedIn(other.client)]).toEqual([false, true]);
    expect(await db().$count(sessions, eq(sessions.userId, other.id))).toBe(0);

    const onboarded = await createUser({ verified: false });
    expect((await confirm(await issueToken(onboarded.id, "verify_email"))).data).toEqual({ next: "/dashboard" });
  });

  it("remembers no browser before that, or a stranger could collect tries for a student's address", async () => {
    const user = await createUser({ verified: false });
    const stranger = new Client();
    expect((await signInAs(user.email, PASSWORD, stranger)).headers.getSetCookie()).toEqual([NEW_SESSION]);
    const changed = await stranger.post("/api/account/password", { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
    expect([changed.status, changed.headers.getSetCookie()]).toEqual([200, [NEW_SESSION]]);
    expect(stranger.cookies.has("__Host-device")).toBe(false);
  });

  it("does not use the link up on a wrong password, and says nothing about the password of a dead link", async () => {
    const user = await createUser({ verified: false });
    const token = await issueToken(user.id, "verify_email");
    for (let i = 0; i < 3; i++) expect(await confirm(token, NEW_PASSWORD)).toMatchObject(REFUSED);
    expect(await signedIn(user.client)).toBe(false);
    expect(await db().$count(sessions, eq(sessions.userId, user.id))).toBe(1);
    expect((await confirm(token)).status).toBe(200);
    for (const password of [PASSWORD, NEW_PASSWORD]) {
      expect(await confirm(token, password)).toMatchObject({ status: 400, error: DEAD_LINK });
    }
  });
});

describe("links in emails", () => {
  const paths: Record<TokenPurpose, string> = {
    verify_email: "/api/auth/verify-email",
    reset_password: "/api/auth/reset-password",
  };
  const use = (purpose: TokenPurpose, token: string) =>
    new Client().post(paths[purpose], { token, password: purpose === "reset_password" ? NEW_PASSWORD : PASSWORD });

  it.each(["verify_email", "reset_password"] as const)("%s: once, for 60 minutes, only the newest, only its purpose", async (purpose) => {
    const user = await createUser({ verified: false });
    const older = await issueToken(user.id, purpose);
    const token = await issueToken(user.id, purpose);
    const [row] = await db().select().from(authTokens).where(eq(authTokens.userId, user.id));
    expect(row?.tokenHash).toBe(sha256(token));
    expect(JSON.stringify(row)).not.toContain(token);
    expect(row!.expiresAt.getTime() - row!.createdAt.getTime()).toBe(60 * 60_000);

    const other = purpose === "verify_email" ? "reset_password" : "verify_email";
    const dead = [await use(purpose, older), await use(other, token), await use(purpose, "cut-short"), await use(purpose, "A".repeat(43))];
    for (const answer of dead) expect(answer).toMatchObject({ status: 400, error: DEAD_LINK });

    const uses = await Promise.all(Array.from({ length: 10 }, () => use(purpose, token)));
    expect(uses.map((answer) => answer.status).toSorted()).toEqual([200, ...Array(9).fill(400)]);
    expect(await db().$count(sessions, eq(sessions.userId, user.id))).toBe(purpose === "verify_email" ? 1 : 0);
    expect(await use(purpose, token)).toMatchObject({ status: 400, error: DEAD_LINK });

    const late = await issueToken(user.id, purpose);
    await expireTokens(user.id);
    expect(await use(purpose, late)).toMatchObject({ status: 400, error: DEAD_LINK });
  });

  it("does not deadlock when a new link is requested while the old one is used", async () => {
    const user = await createUser({ verified: false });
    const token = await issueToken(user.id, "verify_email");
    let used: Promise<unknown> | undefined;
    // The two steps of issueToken(), with the old link arriving between them.
    await db().transaction(async (tx) => {
      await tx.select({ id: users.id }).from(users).where(eq(users.id, user.id)).for("no key update");
      used = verifyEmail(new Request(BASE), { token, password: PASSWORD }).catch((error: unknown) => error);
      await new Promise((resolve) => setTimeout(resolve, 500));
      await tx.delete(authTokens).where(eq(authTokens.userId, user.id));
    });
    expect(await used).toBeInstanceOf(ApiError);
  });

  it.each(["/api/auth/resend-verification", "/api/auth/forgot-password"])(
    "%s answers byte for byte the same whoever has an account",
    async (path) => {
      const [confirmed, pending] = [await createUser(), await createUser({ verified: false })];
      const answers = [];
      for (const email of [confirmed.email, pending.email, newEmail()]) answers.push(await new Client().post(path, { email }));
      expect([answers[0]?.status, answers[0]?.text]).toEqual([202, OK]);
      for (const answer of answers) expect(visible(answer)).toEqual(visible(answers[0]!));

      const [mail] = await emailsTo(pending.email);
      const reset = path.endsWith("forgot-password");
      expect(mail?.subject).toBe(reset ? `Choose a new password for ${BRAND}` : `Confirm your email for ${BRAND}`);
      expect((await use(reset ? "reset_password" : "verify_email", tokenIn(mail))).status).toBe(200);
      // A confirmed address needs no second confirmation, but can always reset.
      expect(await db().$count(authTokens, eq(authTokens.userId, confirmed.id))).toBe(reset ? 1 : 0);
    },
  );

  it("resets the password: all sessions end, none starts, every link is cancelled, the address is confirmed", async () => {
    const user = await createUser({ verified: false });
    await signInAs(user.username);
    await issueToken(user.id, "verify_email");
    const spelled = user.email.toUpperCase().replace("EXAMPLE.COM", "example.com");
    await new Client().post("/api/auth/forgot-password", { email: spelled });
    const token = tokenIn((await emailsTo(user.email))[0]);

    // A refused password does not use the link up.
    for (const [password, problem] of [
      ["short", "Use at least 12 characters."],
      [`${user.username}12`, "Do not build your password from your username or email."],
      ["Password1234", TOO_EASY],
      [LEAKED, HAS_LEAKED],
    ] as const) {
      const refused = await new Client().post("/api/auth/reset-password", { token, password });
      expect(refused).toMatchObject({ status: 400, error: { code: "invalid_input", fields: { password: problem } } });
    }
    expect(await db().$count(sessions, eq(sessions.userId, user.id))).toBe(2);

    const answer = await use("reset_password", token);
    expect([answer.status, answer.text, answer.headers.getSetCookie()]).toEqual([200, OK, [NEW_DEVICE]]);
    expect(await db().$count(sessions, eq(sessions.userId, user.id))).toBe(0);
    expect(await db().$count(authTokens, eq(authTokens.userId, user.id))).toBe(0);
    expect((await user.client.patch("/api/account", {})).status).toBe(401);
    expect((await signInAs(user.username)).status).toBe(401);
    expect((await signInAs(user.username, NEW_PASSWORD)).data).toEqual({ next: "/dashboard" });
    expect(await verifyPassword((await account(user.email))!.passwordHash, NEW_PASSWORD)).toBe(true);

    const [, changed] = await emailsTo(user.email, 2);
    expect(changed?.subject).toBe(`Your ${BRAND} password was changed`);
    expect(changed?.text).toMatch(/changed on \w{3} \d{1,2} \w{3} \d{4} at \d\d:\d\d \(Asia\/Dubai\)\. Your other devices were signed out\./);
  });

  it("puts the token in the fragment, links only to this site and loads nothing", async () => {
    const user = await createUser({ verified: false });
    await new Client().post("/api/auth/forgot-password", { email: user.email });
    const [mail] = await emailsTo(user.email);
    for (const body of [mail!.html, mail!.text]) {
      const links = body.match(/https?:\/\/[^\s"<]+/g) ?? [];
      expect(links.length).toBeGreaterThan(0);
      for (const link of links) expect(link).toMatch(new RegExp(`^${BASE}/reset-password#token=[\\w-]{43}$`));
    }
    expect(mail!.html).not.toMatch(/<(img|script|link|style|iframe)|url\(|src=/i);
  });

  it("escapes every value, and keeps a line break from starting a new line", () => {
    const evil = `<img src=x onerror="alert('1')">\r\nBcc: a@b.c & "more"`;
    const url = `${BASE}/x?a="><script>`;
    const { subject, html, text } = renderMail({
      subject: evil,
      preview: evil,
      heading: evil,
      lines: [evil, { text: evil, url }],
      button: { label: evil, url },
      foot: evil,
    });
    expect(subject).not.toMatch(/[\r\n]/);
    expect(html).not.toMatch(/<(img|script)|onerror="|"more"/);
    expect(text).not.toMatch(/^Bcc/m);
    const shown = mailDate(new Date("2026-12-31T21:05:00Z"), "Asia/Dubai");
    expect(shown).toEqual({ day: "Fri 1 Jan", date: "Fri 1 Jan 2027", time: "01:05" });
  });
});

describe("limits", () => {
  const count = (answers: Answer[]) => {
    const refused = answers.filter((answer) => answer.status === 429);
    for (const answer of refused) {
      expect(answer.error?.code).toBe("rate_limited");
      expect(Number(answer.headers.get("retry-after"))).toBeGreaterThan(0);
    }
    return { passed: answers.length - refused.length, refused: refused.length };
  };
  const retryAfter = (answers: Answer[]) => Math.max(...answers.map((answer) => Number(answer.headers.get("retry-after"))));
  const times = (length: number, call: (index: number) => Promise<Answer>) => Promise.all(Array.from({ length }, (_, i) => call(i)));

  it("login: 5 per 15 minutes for an address and name, 20 per hour for an address", async () => {
    const user = await createUser();
    const ip = randomIp();
    const same = await times(7, () => signInAs(user.username, NEW_PASSWORD, new Client(ip)));
    expect(count(same)).toEqual({ passed: 5, refused: 2 });
    expect(retryAfter(same)).toBeLessThanOrEqual(15 * 60);
    // The right password does not get past the limit. Another address does.
    expect((await signInAs(user.username, PASSWORD, new Client(ip))).status).toBe(429);
    expect((await signInAs(user.username)).status).toBe(200);
    const others = await times(17, (i) => signInAs(`${newName()}${i}`, PASSWORD, new Client(ip)));
    expect(count(others)).toEqual({ passed: 15, refused: 2 });
    expect(retryAfter(others)).toBeGreaterThan(15 * 60);
  });

  it("login: 30 per hour for a name from all addresses, the same for a name that nobody has", async () => {
    const user = await createUser();
    const guess = (identifier: string) => signInAs(identifier, NEW_PASSWORD);
    const nobody = newName();
    const [known, unknown] = [await times(33, () => guess(user.username)), await times(33, () => guess(nobody))];
    expect([count(known), count(unknown)]).toEqual([{ passed: 30, refused: 3 }, { passed: 30, refused: 3 }]);
    const [one, other] = [await guess(user.username), await guess(nobody)];
    const withoutWait = ({ headers, ...answer }: Answer) => visible({ ...answer, headers: new Headers([...headers].filter(([name]) => name !== "retry-after")) });
    expect(withoutWait(one)).toEqual(withoutWait(other));
    // Nobody new gets in now, with the right password either.
    expect((await signInAs(user.username)).status).toBe(429);
  }, 90_000);

  /** 30 wrong tries from 30 addresses, counted here to save the server the work. */
  const lockName = (identifier: string) =>
    Promise.all(Array.from({ length: 30 }, () => enforceLimits(["login"], { ip: randomIp(), body: { identifier } })));

  it("login: a browser that signed in before gets in while strangers keep the name locked", async () => {
    const user = await createUser();
    const browser = new Client();
    expect((await signInAs(user.username, PASSWORD, browser)).status).toBe(200);
    expect((await browser.post("/api/auth/logout")).status).toBe(200);
    await Promise.all([lockName(user.username), lockName(user.email)]);
    expect((await signInAs(user.username)).status).toBe(429);
    expect((await signInAs(user.email, PASSWORD, browser)).status).toBe(200);
    // It has 5 wrong tries of its own, and then waits too.
    await browser.post("/api/auth/logout");
    expect(count(await times(7, () => signInAs(user.username, NEW_PASSWORD, browser)))).toEqual({ passed: 5, refused: 2 });
    expect((await signInAs(user.username, PASSWORD, browser)).status).toBe(429);
    // For the account of somebody else this browser is like any other.
    const other = await createUser();
    await lockName(other.username);
    expect((await signInAs(other.username, PASSWORD, browser)).status).toBe(429);
  }, 90_000);

  it("login: right passwords do not count, so a class can sign in on one network", async () => {
    const ip = randomIp();
    const users = await Promise.all(Array.from({ length: 23 }, () => createUser()));
    for (const { username } of users) expect((await signInAs(username, PASSWORD, new Client(ip))).status).toBe(200);
    const [first] = users;
    for (let i = 0; i < 7; i++) expect((await signInAs(first!.username, PASSWORD, new Client(ip))).status).toBe(200);
    expect((await signInAs(first!.username, NEW_PASSWORD, new Client(ip))).status).toBe(401);
  }, 90_000);

  it("the CSRF token has no limit, so nobody can stop the saves of a shared network", async () => {
    const ip = randomIp();
    const answers = await times(70, () => new Client(ip).get("/api/auth/csrf"));
    expect(count(answers)).toEqual({ passed: 70, refused: 0 });
  });

  it("signup: 30 per hour for an address, 3 per hour for an email", async () => {
    const ip = randomIp();
    const answers = await times(32, () => new Client(ip).post("/api/auth/signup", {}));
    expect(count(answers)).toEqual({ passed: 30, refused: 2 });
    expect(retryAfter(answers)).toBeGreaterThan(50 * 60);
    // An hour, not a day: the rest of a campus can come back.
    expect(retryAfter(answers)).toBeLessThanOrEqual(60 * 60);
    const known = await createUser();
    for (const email of [known.email, newEmail()]) {
      expect(count(await times(5, () => new Client().post("/api/auth/signup", { email })))).toEqual({ passed: 3, refused: 2 });
    }
  });

  it("resend and forgot together: 3 per hour for an email, known or not, 10 per hour for an address", async () => {
    const paths = ["/api/auth/resend-verification", "/api/auth/forgot-password"];
    const user = await createUser();
    for (const email of [user.email, newEmail()]) {
      const answers = await times(5, (i) => new Client().post(paths[i % 2]!, { email }));
      expect(count(answers)).toEqual({ passed: 3, refused: 2 });
    }
    const ip = randomIp();
    const answers = await times(12, (i) => new Client(ip).post(paths[i % 2]!, { email: newEmail() }));
    expect(count(answers)).toEqual({ passed: 10, refused: 2 });
  });

  it("verify and reset together: 10 per hour for an address", async () => {
    const ip = randomIp();
    const paths = ["/api/auth/verify-email", "/api/auth/reset-password"];
    const answers = await times(12, (i) => new Client(ip).post(paths[i % 2]!, { token: "A".repeat(43) }));
    expect(count(answers)).toEqual({ passed: 10, refused: 2 });
  });

  it("a campus behind one address can confirm and reset: only links that do not work count", async () => {
    const ip = randomIp();
    const confirmOne = async () => {
      const user = await createUser({ verified: false });
      return confirm(await issueToken(user.id, "verify_email"), PASSWORD, new Client(ip));
    };
    const resetOne = async () => {
      const user = await createUser();
      return new Client(ip).post("/api/auth/reset-password", { token: await issueToken(user.id, "reset_password"), password: NEW_PASSWORD });
    };
    for (let group = 0; group < 2; group++) {
      const right = await times(7, (i) => (i % 2 ? confirmOne() : resetOne()));
      expect(right.map(({ status }) => status)).toEqual(Array(7).fill(200));
    }
    // A good link with a wrong password is a guess too.
    const user = await createUser({ verified: false });
    const token = await issueToken(user.id, "verify_email");
    const wrong = await times(12, () => confirm(token, NEW_PASSWORD, new Client(ip)));
    expect(count(wrong)).toEqual({ passed: 10, refused: 2 });
  });
});

describe("every route", () => {
  const link = "A".repeat(43);
  const bodies = {
    signup: () => ({ username: newName(), email: newEmail(), password: PASSWORD }),
    login: () => ({ identifier: "someone", password: PASSWORD }),
    logout: () => ({}),
    "verify-email": () => ({ token: link, password: PASSWORD }),
    "resend-verification": () => ({ email: newEmail() }),
    "forgot-password": () => ({ email: newEmail() }),
    "reset-password": () => ({ token: link, password: NEW_PASSWORD }),
  };

  it.each(Object.entries(bodies))("%s refuses a missing, foreign or cross-site CSRF token, and unknown fields", async (name, body) => {
    const path = `/api/auth/${name}`;
    const user = await createUser();
    const foreign = await new Client().get<{ token: string }>("/api/auth/csrf");
    const refused = [
      await user.client.post(path, body(), { csrf: false }),
      await user.client.post(path, body(), { headers: { "x-csrf-token": foreign.data.token } }),
      await user.client.post(path, body(), { headers: { origin: "https://evil.example" } }),
    ];
    for (const answer of refused) expect([answer.status, answer.error?.code]).toEqual([403, "csrf_invalid"]);
    const unknown = await user.client.post(path, { ...body(), userId: user.id });
    expect([unknown.status, Object.keys(unknown.error?.fields ?? {})]).toEqual([400, ["userId"]]);
    expect(await signedIn(user.client)).toBe(true);
  });
});

describe("inside one request", () => {
  type Handler = (request: Request, context: { params: Promise<unknown> }) => Promise<Response>;
  const load = async () => ({
    signup: (await import("@/app/api/auth/signup/route")).POST as Handler,
    "resend-verification": (await import("@/app/api/auth/resend-verification/route")).POST as Handler,
    "forgot-password": (await import("@/app/api/auth/forgot-password/route")).POST as Handler,
  });
  const call = async (handler: Handler, body: object) => {
    const cookie = `__Host-pre=${randomBytes(32).toString("base64url")}`;
    const { token } = issueCsrfToken(new Request(BASE, { headers: { cookie } }));
    const headers = { cookie, origin: BASE, "x-csrf-token": token, "content-type": "application/json", "x-forwarded-for": randomIp() };
    const response = await handler(new Request(BASE, { method: "POST", headers, body: JSON.stringify(body) }), { params: Promise.resolve({}) });
    return { status: response.status, text: await response.text() };
  };
  const bodyFor = (name: string, email: string) =>
    name === "signup" ? { username: newName(), email, password: PASSWORD } : { email };

  it("does everything that depends on an account after the answer, without taking from the email cap before", async () => {
    for (const [name, handler] of Object.entries(await load())) {
      const user = await createUser({ verified: false });
      const fresh = newEmail();
      for (const email of [user.email, fresh]) {
        jobs.length = 0;
        vi.mocked(cap.reserveEmail).mockClear();
        expect(await call(handler, bodyFor(name, email))).toEqual({ status: 202, text: OK });
        expect(jobs).toHaveLength(1);
        expect(cap.reserveEmail).not.toHaveBeenCalled();
        expect(await db().$count(authTokens, eq(authTokens.userId, user.id))).toBe(0);
        expect(await account(fresh)).toBeUndefined();
        if (email === fresh) {
          await jobs[0]!.work();
          expect(cap.reserveEmail).toHaveBeenCalledTimes(name === "signup" ? 1 : 0);
        }
      }
    }
  });

  it("stops sign-up and resend when only the part for confirmed students is left, and not forgot password", async () => {
    const [user, pending] = [await createUser(), await createUser({ verified: false })];
    vi.mocked(cap.hasEmailRoom).mockImplementation((purpose) => Promise.resolve(purpose === "account"));
    try {
      for (const [name, handler] of Object.entries(await load())) {
        const answers = [];
        for (const email of [user.email, pending.email, newEmail()]) answers.push(await call(handler, bodyFor(name, email)));
        expect(answers.map(({ status }) => status), name).toEqual(Array(3).fill(name === "forgot-password" ? 202 : 503));
        for (const answer of answers) expect(answer).toEqual(answers[0]);
      }
      expect(jobs.map(({ name }) => name)).toEqual(Array(3).fill("forgot_password"));
    } finally {
      vi.mocked(cap.hasEmailRoom).mockReset();
    }
  });

  it("counts every email to an unconfirmed address as a sign-up, and leaves the last 10% to the others", async () => {
    const [user, pending] = [await createUser(), await createUser({ verified: false })];
    const handlers = await load();
    const purposes = async (work: () => Promise<unknown>) => {
      jobs.length = 0;
      vi.mocked(cap.reserveEmail).mockClear();
      await work();
      for (const job of jobs) await job.work();
      return vi.mocked(cap.reserveEmail).mock.calls.map(([purpose]) => purpose);
    };
    const ask = (name: keyof typeof handlers, email: string) => purposes(() => call(handlers[name], bodyFor(name, email)));
    expect(await ask("signup", newEmail())).toEqual(["signup"]);
    expect(await ask("signup", pending.email)).toEqual(["signup"]);
    // "You already have an account": anyone can ask for that one too.
    expect(await ask("signup", user.email)).toEqual(["signup"]);
    expect(await ask("resend-verification", pending.email)).toEqual(["signup"]);
    expect(await ask("forgot-password", pending.email)).toEqual(["signup"]);
    expect(await ask("forgot-password", user.email)).toEqual(["account"]);

    const owner = { username: "x", email: user.email, timezone: "Asia/Dubai" };
    expect(await purposes(() => sendPasswordChanged({ ...owner, emailVerifiedAt: null }, new Date()))).toEqual(["signup"]);
    // The reset link proved the address, so this one is confirmed.
    const reset = await resetPassword(await issueToken(pending.id, "reset_password"), NEW_PASSWORD);
    expect(await purposes(() => sendPasswordChanged(reset, new Date()))).toEqual(["account"]);
  });

  it.each(["EMAIL_DAILY_CAP", "EMAIL_MONTHLY_CAP"])("answers 503 email_paused to every address when %s is reached, and starts nothing", async (cap) => {
    const user = await createUser();
    vi.resetModules();
    // The spied copy would keep the cap it has already read.
    vi.doUnmock("@/lib/email/cap");
    vi.stubEnv(cap, "0");
    try {
      for (const [name, handler] of Object.entries(await load())) {
        const answers = [];
        for (const email of [user.email, newEmail()]) answers.push(await call(handler, bodyFor(name, email)));
        expect(answers[0]?.status).toBe(503);
        expect(JSON.parse(answers[0]!.text)).toEqual({
          error: { code: "email_paused", message: "We cannot send any more emails today. Please try again tomorrow." },
        });
        expect(answers[1]).toEqual(answers[0]);
      }
      expect(jobs).toHaveLength(0);
    } finally {
      vi.unstubAllEnvs();
      vi.doMock("@/lib/email/cap", { spy: true });
      vi.resetModules();
    }
  });

  describe("the look-up of leaked passwords", () => {
    let service: Server;
    let asked = 0;
    let answerAfter: Promise<unknown>;

    beforeAll(async () => {
      service = createServer(async (_, response) => {
        asked++;
        await answerAfter;
        response.end(`${"0".repeat(35)}:0`);
      });
      await new Promise<void>((resolve) => service.listen(0, "127.0.0.1", resolve));
    });
    beforeEach(() => {
      asked = 0;
      answerAfter = Promise.resolve();
    });
    afterEach(() => {
      vi.unstubAllEnvs();
      vi.resetModules();
    });
    afterAll(() => new Promise((resolve) => service.close(resolve)));

    /** A fresh copy of the code that asks this address. */
    const using = async (url = `http://127.0.0.1:${(service.address() as AddressInfo).port}`) => {
      vi.stubEnv("PWNED_PASSWORDS_URL", url);
      vi.resetModules();
      const [{ signup }, flows] = await Promise.all([load(), import("@/lib/auth/flows")]);
      return { signup, resetPassword: flows.resetPassword };
    };

    it("happens once, before the answer, and takes as long whoever has an account", async () => {
      const { signup } = await using();
      const emails = [(await createUser()).email, (await createUser({ verified: false })).email, newEmail()];
      const times: number[] = [];
      for (const email of emails) {
        asked = 0;
        jobs.length = 0;
        // Longer than the 300 ms that every answer takes, so that a difference would show.
        answerAfter = new Promise((resolve) => setTimeout(resolve, 600));
        const start = performance.now();
        expect(await call(signup, bodyFor("signup", email))).toEqual({ status: 202, text: OK });
        times.push(performance.now() - start);
        expect(asked).toBe(1);
        for (const { work } of jobs) await work();
        expect(asked).toBe(1);
      }
      expect(Math.min(...times)).toBeGreaterThan(550);
      expect(Math.max(...times) - Math.min(...times)).toBeLessThan(200);
    });

    it("does not happen for a password that breaks our own rules, or for a dead link", async () => {
      const { signup, resetPassword } = await using();
      expect((await call(signup, { ...bodyFor("signup", newEmail()), password: "Password1234" })).status).toBe(400);
      await expect(resetPassword("A".repeat(43), NEW_PASSWORD)).rejects.toMatchObject({ code: "invalid_input", fields: DEAD_LINK.fields });
      expect(asked).toBe(0);
    });

    it("locks nothing while it waits, and the link works once", async () => {
      const { resetPassword } = await using();
      const user = await createUser();
      const token = await issueToken(user.id, "reset_password");
      let answer: (value?: unknown) => void = () => undefined;
      answerAfter = new Promise((resolve) => (answer = resolve));
      const resets = [resetPassword(token, NEW_PASSWORD), resetPassword(token, NEW_PASSWORD)];
      const settled = Promise.allSettled(resets);
      await vi.waitFor(() => expect(asked).toBe(2));
      await db().transaction(async (tx) => {
        // `nowait` fails at once when somebody else holds the row.
        expect(await tx.execute(sql`select 1 from users where id = ${user.id} for update nowait`)).toMatchObject({ rowCount: 1 });
        expect(await tx.execute(sql`select 1 from auth_tokens where user_id = ${user.id} and used_at is null for update nowait`)).toMatchObject({ rowCount: 1 });
      });
      answer();
      expect((await settled).map(({ status }) => status).toSorted()).toEqual(["fulfilled", "rejected"]);
      expect((await signInAs(user.username, NEW_PASSWORD)).status).toBe(200);
    });

    it("stops nobody when the service is down", async () => {
      const { signup, resetPassword } = await using("http://127.0.0.1:1");
      const email = newEmail();
      expect(await call(signup, { ...bodyFor("signup", email), password: LEAKED })).toEqual({ status: 202, text: OK });
      for (const { work } of jobs) await work();
      expect(await account(email)).toBeDefined();
      const user = await createUser();
      expect((await resetPassword(await issueToken(user.id, "reset_password"), LEAKED)).username).toBe(user.username);
    });
  });
});

describe("timing", () => {
  const median = (values: number[]) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)]!;
  const measure = async (work: () => Promise<unknown>) => {
    const start = performance.now();
    await work();
    return performance.now() - start;
  };

  it("takes as long to refuse an unknown user as a wrong password, before the 300 ms floor hides it", async () => {
    const user = await createUser();
    const costs = [];
    for (const identifier of [user.username, newName()]) {
      vi.mocked(argon2.verify).mockClear();
      expect(await signIn(new Request(BASE), { identifier, password: NEW_PASSWORD })).toBeNull();
      costs.push(vi.mocked(argon2.verify).mock.calls.map(([hash]) => argon2.parseOptions(String(hash))));
    }
    expect(costs[0]).toHaveLength(1);
    expect(costs[1]).toEqual(costs[0]);

    const attempt = (identifier: string) => measure(() => signIn(new Request(BASE), { identifier, password: NEW_PASSWORD }));
    const [known, unknown]: [number[], number[]] = [[], []];
    for (let i = 0; i < 11; i++) {
      known.push(await attempt(user.username));
      unknown.push(await attempt(newName()));
    }
    // The fastest of each: the work itself, with the least noise from a busy machine.
    const ratio = Math.min(...unknown) / Math.min(...known);
    expect(ratio).toBeGreaterThan(0.4);
    expect(ratio).toBeLessThan(2.5);
  });

  it.each(["login", "signup"])("answers %s in the same time for known and unknown accounts", async (name) => {
    const user = await createUser();
    const body = (known: boolean) => {
      if (name === "login") return { identifier: known ? user.username : newName(), password: NEW_PASSWORD };
      return { username: newName(), email: known ? user.email : newEmail(), password: PASSWORD };
    };
    const attempt = async (known: boolean) => {
      const client = new Client();
      const csrf = await client.get<{ token: string }>("/api/auth/csrf");
      return measure(() => client.post(`/api/auth/${name}`, body(known), { headers: { "x-csrf-token": csrf.data.token } }));
    };
    const [known, unknown]: [number[], number[]] = [[], []];
    for (let i = 0; i < 7; i++) {
      known.push(await attempt(true));
      unknown.push(await attempt(false));
    }
    expect(Math.min(...known, ...unknown)).toBeGreaterThan(290);
    expect(Math.abs(median(known) - median(unknown))).toBeLessThan(150);
    if (name === "signup") await emailsTo(addresses.at(-1)!);
  });
});
