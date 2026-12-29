import { mkdir, writeFile } from "node:fs/promises";
import { chromium, type BrowserContextOptions, type Locator, type Page, type Request } from "playwright-core";
import { afterAll, expect, test as base } from "vitest";
import { BASE, cleanUp, randomIp, type TestUser } from "./app";

/**
 * The installed Chrome, used like a student uses it: controls are found by role and name, and nothing waits for a
 * fixed time. Every test also fails on what no journey may cause: an error on the page or in the console, something
 * the Content-Security-Policy stops, a request to another site, and an answer of 400 or more that was not announced.
 */

export const PHONE = { width: 390, height: 844 };
export const DESKTOP = { width: 1440, height: 900 };
/** The dev server compiles a page when it is opened for the first time. */
const dev = process.env.TEST_TARGET === "dev";
const FOR_A_PAGE = dev ? 60_000 : 15_000;
const FOR_A_CONTROL = dev ? 20_000 : 10_000;

export interface OpenOptions extends BrowserContextOptions {
  /** Signed in with this student's session. Without it nobody is signed in. */
  as?: TestUser;
  /** Every refusal this journey causes, in order: "POST /api/auth/login 401". */
  refusals?: string[];
}

declare global {
  interface Window {
    reportViolation?: (what: string) => void;
  }
}

/** The requests of each page that have no answer yet. */
const underWay = new WeakMap<Page, Set<Request>>();

type Open = (options?: OpenOptions) => Promise<Page>;

export const test = base
  .extend("chrome", { scope: "file" }, async ({}, { onCleanup }) => {
    const chrome = await chromium.launch({ channel: "chrome" });
    onCleanup(() => chrome.close());
    return chrome;
  })
  .extend("open", async ({ chrome, task }, { onCleanup }): Promise<Open> => {
    const checks: (() => void)[] = [];
    const pages: Page[] = [];
    onCleanup(async () => {
      if (task.result?.state === "fail") await keepPictures(task.name, pages);
      await Promise.all([...new Set(pages.map((page) => page.context()))].map((context) => context.close()));
      for (const check of checks) check();
    });
    return async ({ as, refusals = [], ...options } = {}) => {
      const context = await chrome.newContext({
        viewport: DESKTOP,
        locale: "en-GB",
        timezoneId: "Asia/Dubai",
        // Limits count by address, so every window gets its own.
        extraHTTPHeaders: { "x-forwarded-for": randomIp() },
        ...options,
      });
      context.setDefaultTimeout(FOR_A_CONTROL);
      context.setDefaultNavigationTimeout(FOR_A_PAGE);
      const problems: string[] = [];
      const refused: string[] = [];
      context.on("page", (page) => {
        pages.push(page);
        const open = new Set<Request>();
        underWay.set(page, open);
        page.on("request", (request) => open.add(request));
        page.on("requestfinished", (request) => open.delete(request));
        page.on("requestfailed", (request) => open.delete(request));
      });
      context.on("weberror", (error) => problems.push(`page error: ${error.error().stack ?? error.error().message}`));
      context.on("console", (message) => {
        // The answers themselves are looked at below.
        const answer = message.text().startsWith("Failed to load resource: the server responded with a status of");
        if (message.type() === "error" && !answer) problems.push(`console: ${message.text()}`);
      });
      context.on("request", (request) => {
        const url = new URL(request.url());
        if (url.protocol.startsWith("http") && url.origin !== BASE) problems.push(`request to ${url.origin}`);
      });
      context.on("response", (response) => {
        if (response.status() >= 400) refused.push(`${response.request().method()} ${new URL(response.url()).pathname} ${response.status()}`);
      });
      await context.exposeFunction("reportViolation", (what: string) => problems.push(`blocked by the policy: ${what}`));
      await context.addInitScript(() => {
        addEventListener("securitypolicyviolation", (event) => window.reportViolation?.(`${event.effectiveDirective} ${event.blockedURI}`));
      });
      if (dev) {
        // The button of the dev server lies over the page. A sheet, because an element would not match the server's HTML.
        await context.addInitScript(() => {
          const sheet = new CSSStyleSheet();
          sheet.replaceSync("nextjs-portal { display: none }");
          document.adoptedStyleSheets.push(sheet);
        });
      }
      if (as) {
        await context.addCookies([
          { name: "__Host-session", value: as.client.cookies.get("__Host-session") ?? "", url: BASE.replace("http:", "https:"), secure: true, httpOnly: true, sameSite: "Lax" },
        ]);
      }
      checks.push(() => {
        expect(problems, "what went wrong on the pages").toEqual([]);
        expect(refused, "the refused requests").toEqual(refusals);
      });
      return context.newPage();
    };
  });

afterAll(cleanUp);

/** A picture of each page, and what a screen reader finds there, for a test that failed. `.dev` is not in git. */
async function keepPictures(name: string, pages: Page[]): Promise<void> {
  await mkdir(".dev/browser", { recursive: true });
  for (const [index, page] of pages.entries()) {
    const file = `.dev/browser/${name.replace(/\W+/g, "-").slice(0, 60)}-${index + 1}`;
    try {
      await page.screenshot({ path: `${file}.png`, timeout: 5_000 });
      const open = [...(underWay.get(page) ?? [])].map((request) => `no answer yet: ${request.method()} ${request.url()}`);
      const state = `document: ${await page.evaluate(() => document.readyState)}`;
      await writeFile(`${file}.txt`, [page.url(), state, ...open, await page.locator("body").ariaSnapshot({ timeout: 5_000 })].join("\n"));
      console.log(`${page.url()} is in ${file}.png and .txt`);
    } catch {
      // The page is closed already.
    }
  }
}

/**
 * Loaded, and React answers. A press before that can be lost. The server sends the slow part of a page in a hidden
 * `div` with the id `S:0`; until that is gone, everything in it can be there twice.
 */
export async function ready(page: Page): Promise<void> {
  await page.waitForLoadState("load");
  await page.waitForFunction(() => {
    if (document.querySelector('div[hidden][id^="S:"]')) return false;
    const controls = [...document.querySelectorAll("main button, main input, main select, main textarea, main a[href]")];
    return controls.length > 0 && controls.every((control) => Object.keys(control).some((key) => key.startsWith("__reactProps$")));
  });
}

export async function visit(page: Page, path: string): Promise<void> {
  await page.goto(BASE + path);
  await ready(page);
}

/** Waits until nothing is on its way from the server, nothing changes and nothing moves any more. */
export async function calm(page: Page): Promise<void> {
  await expect
    .poll(
      async () => {
        await page.evaluate(
          () =>
            new Promise<void>((resolve) => {
              const done = () => {
                changes.disconnect();
                resolve();
              };
              let timer = setTimeout(done, 200);
              const changes = new MutationObserver(() => {
                clearTimeout(timer);
                timer = setTimeout(done, 200);
              });
              changes.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
            }),
        );
        return underWay.get(page)?.size ?? 0;
      },
      { interval: 0 },
    )
    .toBe(0);
}

/** Waits for a page that a press leads to. */
export async function arrive(page: Page, path: string | RegExp): Promise<void> {
  await page.waitForURL((url) => (typeof path === "string" ? url.pathname === path : path.test(url.pathname + url.search)));
  await ready(page);
}

/** Waits until all of these can be seen. */
export async function sees(...what: Locator[]): Promise<void> {
  await Promise.all(what.map((one) => one.waitFor()));
}

/** Waits until none of these can be seen. */
export async function gone(...what: Locator[]): Promise<void> {
  await Promise.all(what.map((one) => one.waitFor({ state: "hidden" })));
}

/** By role and full name. */
type Place = Page | Locator;
/** Without those that cannot be pressed any more, such as in a message that is fading out. */
export const button = (place: Place, name: string | RegExp): Locator =>
  place.getByRole("button", { name, exact: true }).and(place.locator(":not([inert] *)"));
export const link = (place: Place, name: string | RegExp): Locator => place.getByRole("link", { name, exact: true });
export const heading = (place: Place, name: string | RegExp): Locator => place.getByRole("heading", { name, exact: true });
/** Presses the label, as the round and square inputs themselves are hidden behind it. */
export const choose = (place: Locator, name: string, role: "radio" | "checkbox" = "radio"): Promise<void> =>
  place.locator("label").filter({ has: place.page().getByRole(role, { name, exact: true }) }).click();
export const dialog = (page: Page, name: string | RegExp): Locator => page.getByRole("dialog", { name, exact: true });
/** A field by its label. */
export const field = (place: Place, label: string | RegExp): Locator => place.getByLabel(label, { exact: true });

/** What the screen says when something was done, in the corner. */
export const toast = (page: Page, text: string | RegExp): Locator => page.locator("[data-toasts]").getByText(text);

/** Everything that leaves the browser from now on, but for the part of an address that a browser keeps to itself. */
export function outgoing(page: Page): string[] {
  const sent: string[] = [];
  page.context().on("request", (request) => {
    sent.push([request.method(), request.url().split("#")[0], request.postData() ?? "", JSON.stringify(request.headers())].join(" "));
  });
  return sent;
}

/** What has the focus: its role in the page and its name, or "nothing". */
export const focused = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const element = document.activeElement;
    if (!element || element === document.body) return "nothing";
    const label = element.getAttribute("aria-label") ?? (element as HTMLInputElement).labels?.[0]?.innerText ?? (element as HTMLElement).innerText;
    return `${element.tagName.toLowerCase()} ${label.replace(/\s+/g, " ").trim()}`.trim();
  });
