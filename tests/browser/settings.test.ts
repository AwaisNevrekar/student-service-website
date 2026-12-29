import { eq } from "drizzle-orm";
import { expect } from "vitest";
import { sessions, users } from "@/db/schema";
import { createSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { addDays, localDate } from "@/lib/logic";
import { BASE, Client, createUser, PASSWORD } from "../support/app";
import { arrive, button, dialog, field, focused, gone, heading, sees, test, toast, visit } from "../support/browser";

test("settings: theme, first day of the week, time zone, password, and the end of the account", async ({ open }) => {
  const student = await createUser();
  const tomorrow = addDays(localDate(new Date(), "Asia/Dubai"), 1);
  await student.client.post("/api/events", { type: "assignment", title: "Lab report", startsAt: `${tomorrow}T19:59:00.000Z` });
  const row = async () => (await db().select().from(users).where(eq(users.id, student.id)))[0];
  const page = await open({ as: student });
  await visit(page, "/settings");

  // Dark, also after the page is loaded again.
  const colour = () => page.evaluate(() => getComputedStyle(document.body).color);
  const light = await colour();
  const theme = page.getByRole("switch", { name: "Dark theme" });
  await button(page, /^Account menu/).click();
  expect(await theme.getAttribute("aria-checked")).toBe("false");
  await theme.click();
  await expect.poll(() => theme.getAttribute("aria-checked")).toBe("true");
  await expect.poll(colour).not.toBe(light);
  await visit(page, "/settings");
  expect(await page.locator("html").getAttribute("data-theme")).toBe("dark");
  expect(await colour()).not.toBe(light);
  await button(page, /^Account menu/).click();
  await expect.poll(() => theme.getAttribute("aria-checked")).toBe("true");
  await theme.click();
  await expect.poll(colour).toBe(light);
  await page.keyboard.press("Escape");

  await field(page, "First day of the week").selectOption("Wednesday");
  await expect.poll(async () => (await row())?.weekStart).toBe(3);
  await sees(page.getByRole("status").getByText("Saved"));
  // 23:59 in Dubai is 04:59 of the next day in Tokyo.
  await field(page, "Time zone").selectOption("Asia/Tokyo");
  await expect.poll(async () => (await row())?.timezone).toBe("Asia/Tokyo");
  await visit(page, "/calendar");
  expect(await page.getByRole("columnheader").first().getAttribute("aria-label")).toBe("Wednesday");
  await visit(page, "/dashboard");
  await sees(page.getByRole("region", { name: "Next deadlines" }).getByText(/, 04:59$/));

  // A new password. The session of another device ends, and this one goes on.
  const phone = new Client();
  phone.cookies.set("__Host-session", await createSession(student.id));
  expect((await phone.get("/api/courses")).status).toBe(200);
  const password = "a long walk to the lighthouse";
  await visit(page, "/settings");
  const form = page.getByRole("region", { name: "Password" });
  await field(form, "Current password").fill(PASSWORD);
  await field(form, "New password").fill(password);
  await button(form, "Save new password").click();
  await sees(toast(page, "Password changed. Your other devices are signed out."));
  expect((await phone.get("/api/courses")).status).toBe(401);
  await visit(page, "/settings");

  // The end.
  const session = (await page.context().cookies(BASE.replace("http:", "https:"))).find(({ name }) => name === "__Host-session")?.value ?? "";
  phone.cookies.set("__Host-session", session);
  expect((await phone.get("/api/courses")).status).toBe(200);
  await button(page, "Delete my account").click();
  const question = dialog(page, "Delete your account?");
  await expect.poll(() => focused(page)).toBe("button Keep my account");
  await button(question, "Keep my account").click();
  await gone(question);
  await button(page, "Delete my account").click();
  await field(question, "Current password").fill(password);
  await button(question, "Delete my account").click();
  const last = dialog(page, "Your account is deleted");
  await sees(last);
  await expect.poll(() => focused(page)).toBe("button Go to the home page");
  expect(await row()).toBeUndefined();
  expect(await db().$count(sessions, eq(sessions.userId, student.id))).toBe(0);
  phone.cookies.set("__Host-session", session);
  expect((await phone.get("/api/courses")).status).toBe(401);
  await button(last, "Go to the home page").click();
  await arrive(page, "/");
  await page.goto(`${BASE}/dashboard`);
  await arrive(page, "/login");
  await sees(heading(page, "Sign in"));
});
