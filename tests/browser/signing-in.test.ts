import { eq } from "drizzle-orm";
import { expect } from "vitest";
import { sessions } from "@/db/schema";
import { db } from "@/lib/db";
import { BASE, createUser, emailsTo, PASSWORD } from "../support/app";
import { arrive, button, field, focused, heading, link, outgoing, ready, sees, test, visit } from "../support/browser";

test("sign out, a wrong password, a forgotten password, the link in the email, and in again with the new one", async ({ open }) => {
  const student = await createUser();
  const page = await open({
    as: student,
    refusals: ["POST /api/auth/login 401", "POST /api/auth/login 401", "POST /api/auth/reset-password 400"],
  });
  const signOut = async () => {
    await button(page, /^Account menu/).click();
    await button(page, "Sign out").click();
    await arrive(page, "/login");
    expect(await db().$count(sessions, eq(sessions.userId, student.id))).toBe(0);
  };
  const signIn = async (password: string) => {
    await field(page, "Username or email").fill(student.username);
    await field(page, "Password").fill(password);
    await button(page, "Sign in").click();
  };

  await visit(page, "/dashboard");
  await sees(heading(page, "Today"));
  await signOut();
  // The page before is not kept for whoever sits down next.
  await page.goBack();
  await arrive(page, "/login");
  expect(await page.content()).not.toContain(student.username);

  await signIn("not the password of anyone");
  await sees(page.getByRole("alert").getByText("Invalid username or password"));
  expect(await field(page, "Username or email").inputValue()).toBe(student.username);
  expect(await field(page, "Password").inputValue()).toBe("");
  await signIn(PASSWORD);
  await arrive(page, "/dashboard");

  await signOut();
  await link(page, "Forgot your password?").click();
  await arrive(page, "/forgot-password");
  await field(page, "Email").fill(student.email);
  await button(page, "Send the link").click();
  await sees(heading(page, "Check your email"), page.getByText(`If ${student.email} has an account, a link is on its way.`));
  await expect.poll(() => focused(page)).toBe("h1 Check your email");

  const [mail] = await emailsTo(student.email);
  const [address = "", token = ""] = /https?:\/\/\S+\/reset-password#token=([\w-]{43})(?=\s|$)/.exec(mail?.text ?? "") ?? [];
  expect(token).not.toBe("");
  const sent = outgoing(page);
  await page.goto(address);
  await ready(page);
  const password = "seven grey herons by the canal";
  await field(page, "New password").fill(password);
  expect(sent.length).toBeGreaterThan(0);
  expect(sent.filter((request) => request.includes(token))).toEqual([]);
  expect(page.url()).toBe(`${BASE}/reset-password`);
  await button(page, "Save new password").click();
  await sees(heading(page, "Your password is changed"));
  await expect.poll(() => focused(page)).toBe("h1 Your password is changed");
  expect(sent.filter((request) => request.includes(token))).toEqual([expect.stringMatching(/^POST \S+\/api\/auth\/reset-password /)]);

  await link(page, "Sign in").click();
  await arrive(page, "/login");
  await signIn(PASSWORD);
  await sees(page.getByRole("alert").getByText("Invalid username or password"));
  await signIn(password);
  await arrive(page, "/dashboard");

  // The same link a second time.
  await page.goto(address);
  await ready(page);
  await field(page, "New password").fill("another password altogether");
  await button(page, "Save new password").click();
  await sees(heading(page, "This link does not work any more"), link(page, "Send a new link"));
  await expect.poll(() => focused(page)).toBe("h1 This link does not work any more");
});
