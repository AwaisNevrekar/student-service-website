# Handoff: ui (landing and privacy pages), 2026-12-28

## What changed
| File | Change |
|---|---|
| `app/(public)/layout.tsx` | New: top bar, footer, base address for the metadata from `APP_ORIGIN` |
| `app/(public)/page.tsx` | New: the landing page `/` |
| `app/(public)/privacy/page.tsx` | New: the privacy page |
| `app/robots.ts`, `app/sitemap.ts` | New: read `APP_ORIGIN` per request, because the build has no environment |
| `components/landing/*.tsx`, `useStrike.ts`, `places.ts`, `visitor.ts` | New: the sections, listed below |
| `components/landing/*.module.css` | New: styles, token values only |

No existing file was edited. No dependency was added.

### Client components
| File | Why it runs in the browser |
|---|---|
| `Bar.tsx` | Phone menu, the pill behind the current section, smooth scroll that moves the focus |
| `HeroCard.tsx` | The stamp strikes the example card |
| `ClosingCard.tsx` | The stamp strikes the last card each time it scrolls into view |
| `Calculator.tsx` | The slider, using `neededForTarget()` |
| `today.tsx` | Changes the server's date to the visitor's own |
| `useStrike.ts` | Hook: the travel of a strike. A second press continues from where the stamp is |

From the design system, also in the browser: `DateStamp`, `Pop`, `Tilt`, `Parallax`, `Disclosure`, `ThemeToggle`, `GlidePill`. Everything else is rendered on the server.

## Contract changes requested or made
| Section | Change | Approved by master (yes/no) |
|---|---|---|
| none | No route, field, token or variable was added | n/a |

## Verified
Chrome, on the shared **development** server. No production build.

| Check | Result |
|---|---|
| Typecheck and ESLint on these files, `npm run contrast` | Clean. 76 pairs, 0 failures |
| Contrast as rendered, on flat colours | Lowest 7.27 light, 7.38 dark |
| Copy against `docs/ux/LANDING.md` | Every sentence of both pages is there, word for word |
| Sideways scroll | `/`: none at 360, 390, 768, 1024, 1280, 1440, 1920, 2560. `/privacy`: none at 360, 390, 768, 1440, 2560. On an emulated phone at 360 and 390 the page cannot be panned sideways, with scripts on or off |
| Hero | Card, headline and button fit in all 7 desktop sizes tried, from 1024x700 to 2560x1300. At 360x740 the headline and button show, and every button keeps its words on one line |
| Scripts off, 360 | All text and dates show, the calculator shows 82.8%, the answers open. The stamp button is hidden |
| Reduced motion | Complete and still: no animation moves, the cards do not pile up, the last date is there |
| Keyboard | 28 stops at 1440, 24 at 360, 23 on `/privacy`, each with a visible ring. Phone menu: Tab stays inside, Escape closes it and gives the focus back |
| Touch | No target under 44 px at 360 |
| Headings, landmarks, names | In order, no control without a name, no double id |
| Stamp | 3 scrolls to the end, 3 strikes. No animation frame asked for in 1 s of rest |
| Layout shift, 3 rounds of scrolling | 0.0000 |
| Signed in | Every sign-up and sign-in link becomes `Open Notch` to `/dashboard` |
| Console and CSP | No errors from these pages. 0 `style=` in the HTML |
| HTML of `/` | 119 KB, 20.7 KB with gzip |
| Screenshots looked at | Both pages at 360, 768, 1440 and 2560 in both themes. For `/privacy` at 2560 only the first screen |

## Unfinished
- **Not run:** production build, Lighthouse, real phones, Safari, Firefox, screen readers.
- **No share image** (`opengraph-image`). The name is not decided, and a date on the stamp would go stale.

## What the next session must know

**Decisions**
1. No `<Suspense>` around content on these pages. React sends large boundaries hidden and shows them with a script, so with scripts off they would stay hidden.
2. Links to sign-up, sign-in and the dashboard have `prefetch={false}`, to keep the first load small.
3. If the database fails, the public pages show as for a visitor and log `public_page_session`. Without a session cookie the database is not asked.
4. The pill in the top bar is neutral, so the accent stays on the button and the stamp.
5. The feature cards pile up only from 64rem wide and 43rem high. Below that, and with reduced motion, they are a plain list.
6. The dates are the server's (`Asia/Dubai`) first, then the visitor's own.

**Trade-offs**
- During a strike at 1440 the stamp passes over the end of the headline for a fraction of a second. At rest it never covers it.
- With reduced motion the date is simply there. `LANDING.md` says it fades in.

**Words not in `LANDING.md`.** The examples needed `Reminders`, `Current grade`, `No scores yet`, `Missed` and `4 of 7`, taken from `COPY.md` and `SCREENS.md`. The landmarks are named `Main`, `Menu`, `Footer` and `On this page`.

**Suggested changes in shared files, not made**
1. `components/ui/RollingNumber.module.css`, `.number`: use `lining-nums` in place of `tabular-nums`. Besley's tabular zero is thin and narrow, so "80%" looks wrong. The landing page overrides it.
2. `components/ui/surface.module.css`, `.day`: the same setting, so the days 10, 20 and 30 probably look the same way. Not checked.
3. `RuledRow` without `trailing` in a narrow container keeps an empty second row, so the title is not centred. Overridden in `hero.module.css`.

**If Lighthouse is under 90,** look first at the number of client components in view on load: the bar, the hero card and its `DateStamp`.
