import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, expect } from "vitest";
import { classMeetings, courses, events, users } from "@/db/schema";
import { db } from "@/lib/db";
import { BASE, emailsTo } from "../support/app";
import { arrive, button, field, focused, gone, heading, link, outgoing, PHONE, ready, sees, test, visit } from "../support/browser";

const username = `first${randomBytes(5).toString("hex")}`;
const email = `${username}@example.com`;
const password = "yellow kettle on the third shelf";

const student = async () => (await db().select().from(users).where(eq(users.emailKey, email)))[0];

afterAll(async () => {
  await db().delete(users).where(eq(users.emailKey, email));
});

test("a new student signs up, confirms the email with a press, sets up in 3 steps and sees Today", async ({ open }) => {
  const page = await open({ viewport: PHONE });
  await visit(page, "/");
  await link(page, "Create your account").first().click();
  await arrive(page, "/signup");
  await field(page, "Username").fill(username);
  await field(page, "Email").fill(email);
  await field(page, "Password").fill(password);
  // The terms open beside the form. Back from the same tab would bring it empty.
  const [terms] = await Promise.all([page.context().waitForEvent("page"), link(page, "terms (opens in a new tab)").click()]);
  await ready(terms);
  await sees(heading(terms, "Terms"));
  await terms.close();
  expect(await field(page, "Password").inputValue()).toBe(password);
  await button(page, "Create your account").click();
  await page.waitForURL("**/check-email");
  await sees(heading(page, "Check your email"), page.getByText(email));

  const [mail] = await emailsTo(email);
  const [address = "", token = ""] = /https?:\/\/\S+\/verify-email#token=([\w-]{43})(?=\s|$)/.exec(mail?.text ?? "") ?? [];
  expect(token).not.toBe("");

  // Everything that leaves the browser from here to the press. Mail programs open links too, so opening it may do nothing.
  const sent = outgoing(page);
  await page.goto(address);
  await ready(page);
  await sees(heading(page, "Confirm your email"));
  await field(page, "Password").fill(password);
  expect(sent.length).toBeGreaterThan(0);
  expect(sent.filter((request) => request.includes(token))).toEqual([]);
  expect(page.url()).toBe(`${BASE}/verify-email`);
  expect((await student())?.emailVerifiedAt).toBeNull();
  await button(page, "Confirm and sign in").click();
  await arrive(page, "/welcome");
  expect(sent.filter((request) => request.includes(token))).toEqual([expect.stringMatching(/^POST \S+\/api\/auth\/verify-email /)]);
  expect((await student())?.emailVerifiedAt).toBeInstanceOf(Date);

  // Step 1 of 3
  await sees(heading(page, `Welcome, ${username}`));
  for (const name of ["Physics I", "Calculus II"]) {
    await field(page, "Course name").fill(name);
    await button(page, "Add").click();
    await sees(button(page, `Delete ${name}`));
  }
  await button(page, "Next").click();

  // Step 2 of 3
  await sees(heading(page, "When are your classes?"), page.getByText("Step 2 of 3"));
  await expect.poll(() => focused(page)).toBe("h1 When are your classes?");
  expect(await page.getByRole("radio", { name: "Physics I" }).isChecked()).toBe(true);
  await button(page, "Monday").click();
  await button(page, "Wednesday").click();
  await field(page, "Starts").fill("11:00");
  await field(page, "Ends").fill("12:15");
  await button(page, "Add these times").click();
  await sees(page.getByText("Mon, Wed 11:00 to 12:15"));
  await button(page, "Next").click();

  // Step 3 of 3
  await sees(heading(page, "What is due next?"), page.getByText("Step 3 of 3"));
  await field(page, "Title").fill("Lab report 1");
  await button(page, "Tomorrow").click();
  await field(page, "Course (optional)").selectOption("Physics I");
  await button(page, "Finish").click();

  await arrive(page, "/dashboard");
  await sees(heading(page, "Today"), page.getByText("Lab report 1"));
  await gone(page.getByText("Step 3 of 3"));

  const me = await student();
  const id = me?.id ?? "";
  expect(me).toMatchObject({ timezone: "Asia/Dubai", onboardedAt: expect.any(Date) });
  const [physics, calculus] = await db().select().from(courses).where(eq(courses.userId, id)).orderBy(courses.createdAt);
  expect([physics?.name, calculus?.name]).toEqual(["Physics I", "Calculus II"]);
  const times = await db().select().from(classMeetings).where(eq(classMeetings.userId, id)).orderBy(classMeetings.weekday);
  expect(times).toMatchObject([1, 3].map((weekday) => ({ courseId: physics?.id, weekday, startMinute: 660, endMinute: 735 })));
  const [due] = await db().select().from(events).where(eq(events.userId, id));
  expect(due).toMatchObject({ type: "assignment", title: "Lab report 1", courseId: physics?.id });
});
