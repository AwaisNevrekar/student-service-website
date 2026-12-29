import { expect } from "vitest";
import { localDate } from "@/lib/logic";
import { createUser, PASSWORD } from "../support/app";
import { arrive, button, field, heading, sees, test, visit } from "../support/browser";
import { fillAccount } from "../support/records";

test("signing out in one tab empties the other, and the next student sees nothing of the one before", async ({ open }) => {
  const [ada, ben] = await Promise.all([createUser(), createUser()]);
  const today = localDate(new Date(), "Asia/Dubai");
  await Promise.all([fillAccount(ada.id, "Adas", today), fillAccount(ben.id, "Bens", today)]);

  const one = await open({ as: ada });
  const two = await one.context().newPage();
  await visit(one, "/dashboard");
  await visit(two, "/courses");
  await sees(one.getByText("Adas exam").first(), two.getByText("Adas course").first());

  await button(one, /^Account menu/).click();
  await button(one, "Sign out").click();
  await Promise.all([arrive(one, "/login"), arrive(two, "/login")]);

  await field(one, "Username or email").fill(ben.username);
  await field(one, "Password").fill(PASSWORD);
  await button(one, "Sign in").click();
  await arrive(one, "/dashboard");

  /** Everything the tab holds: the page with its scripts, and what it stored. */
  const everything = async (tab: typeof one) =>
    (await tab.content()) + (await tab.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie, history.state])));
  const nothingOfAda = async () => {
    for (const tab of [one, two]) {
      const held = await everything(tab);
      expect(held).not.toContain("Adas");
      expect(held).not.toContain(ada.username);
    }
  };
  await sees(heading(one, "Today"), one.getByText("Bens exam").first(), one.getByText(ben.username).first());
  await nothingOfAda();

  // Also not on the other pages. In the second tab there is no way back to what it showed before.
  await visit(one, "/courses");
  await sees(one.getByText("Bens course").first());
  await two.goBack();
  expect(two.url()).toBe("about:blank");
  await visit(two, "/calendar");
  await sees(heading(two, /^Calendar, /));
  await nothingOfAda();
});
