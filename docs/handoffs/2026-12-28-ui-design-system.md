# Handoff: ui (design system), 2026-12-28

## What changed
| File | Change |
|---|---|
| `styles/tokens.css`, `materials.css`, `motion.css`, `base.css`, `app/globals.css` | New: tokens, materials, motion, element styles, Tailwind mapping |
| `scripts/contrast.ts`, `docs/DESIGN_TOKENS.md` | New: `npm run contrast`, token reference with measured ratios |
| `public/textures/stone.svg`, `card-stock.svg`, `book-cloth.svg`, `ink.svg` | New: textures, and the mask for the printed mark |
| `app/layout.tsx`, `not-found.tsx`, `error.tsx`, `global-error.tsx`, `icon.svg` | New: root layout with theme cookie and skip link, error pages, icon |
| `components/theme.ts` | New: theme cookie name, colours and reader, shared by server and browser |
| `components/ui/`, `components/motion/`, `components/stamp/` | New: every component listed below |

There is **no `app/loading.tsx`**, although the brief asked for one. See decision 1.

## Contract changes requested or made
| Section | Change | Approved by master (yes/no) |
|---|---|---|
| 12 | Tokens beyond the contract list, all in `docs/DESIGN_TOKENS.md`. The ones screens use: `--bg-hover`, `--solid`, `--solid-ink`, `--line-control`, `--space-section`, `--space-gutter`, `--tap`, `--header-h`, `--measure`, `--z-bar`, `--z-toast` | no |
| 2 | No root `loading.tsx`. Each signed-in route gets its own | no |
| 13 | Fonts: `@fontsource-variable/besley` (display) and `@fontsource-variable/libre-franklin` (text). Both OFL as far as I know. File sizes and Besley's tabular figures are UNKNOWN until installed. System fonts are used until then | no |

## Verified
Chrome, production build, on a temporary preview page (deleted). The machine was often at 100% CPU from other agents' tests.

| Check | Result |
|---|---|
| `npm run contrast` | 76 pairs, 0 failures. Lowest text 4.95, lowest non-text 3.52. Accent 125 degrees from the plum |
| `npm run typecheck`, ESLint on these files, `npm run build` | Pass, on the final files without the preview |
| Real CSP | 0 `style=` in the server HTML, no console or CSP errors |
| Buttons: 5 variants, both themes, rest, hover, press, focus | Every label at least 10.1:1. Focus ring 2px |
| Tabs | 6 clicks, 6 glides, first movement after 25 to 64 ms. Turning back half way has no jump |
| Sideways scroll at 360, 390, 768, 1024, 1440, 2560 | None |
| Stamp | Rolls in to the date. Fling, drag past the end, click and tap all roll back to it. No animation frames requested when still |
| Theme | One press switches and is remembered. A second press 0 to 450 ms later goes back, by mouse and by keyboard |
| Dialog and sheet | Focus lands on the safe button, the first field or the heading, and returns to the opener. Escape closes |
| Reduced motion | No movement, only fades; the theme changes at once; the main heading is there from the first paint |
| Touch, 390 px | No lean or tilt, targets 44 px (measured on an earlier build) |
| Scripts off | The page and the date show |
| Error pages | 404 answers 404, a crashed page and a crashed layout answer 500. None prints the error |
| Lighthouse mobile, preview page | Final build: 92, and 91 with reduced motion. The builds just before: 96, 90, 87, 86. Several runs did not record. **Not the landing page** |

## Unfinished
- **Fonts.** After approval: `app/fonts.ts` with `next/font/local`, `adjustFontFallback` "Times New Roman" (display) and "Arial" (text), feeding `--font-display` and `--font-text`. The numerals of the date stamp and `RollingNumber` need a new look then.
- **The landing page's Lighthouse score** has not been measured. The preview shows little room: total blocking time was 230 to 510 ms, mostly the first
  layout of a long page and React starting. Keep client components few and measure early.
- Not tested: real phones, Safari and Firefox, screen readers, the sheet's swipe down, the exact tilt angle.

## What the next session must know

**Decisions**
1. A root `loading.tsx` makes the server send a skeleton first, for every page. Tested: with scripts off the page stayed a skeleton, and a crashed page answered 200. Without it the page shows and the crash answers 500. Put `loading.tsx` in the signed-in route folders only, never above `/`, `/privacy` or the auth pages.
2. Import each component from its own file. There is no index file on purpose: it would pull every component into every page.
3. Styles sit in cascade layers. A new `*.module.css` must start with `@layer theme, base, components, utilities;` and put its rules in `@layer components`, or it can load first and break the order (this happened on the global error page).
4. Accent goes on the current page's pill and one button in view. Add in the navigation is `variant="primary"`.
5. After deleting a page, `npm run typecheck` fails on old files in `.next/types` until the next build.
6. No `style=`, `next/image`, `data:` image or library that injects styles: the CSP blocks them.

**Every page** needs one `<main id="main" tabIndex={-1}>`, where the skip link lands. The page texture is on `<html>`. The signed-in layout mounts `<Toaster />` once and sets `--toast-lift` on phones, so toasts clear the tab bar (default `1rem` from the bottom).

**Classes:** `mat-card`, `mat-sunken`, `mat-cloth` (with `data-theme="dark"`), `raise-s|m|l`, `glass`, `glass-chip`, `ruled`, `label`, `display`, `numeric`, `prose-width`, `link`, `enter-settle` (use it on the main heading, it never hides it), `enter-rise` with `enter-1|2|3`. `<mark>` is the highlighter, once per view.

### components/ui
Fields also take every normal attribute of their element (`name`, `value`, `defaultValue`, `onChange`, `required`, `autoComplete`).

| Component (file) | Props | Example |
|---|---|---|
| `Button` | `variant` accent, primary, secondary (default), ghost, danger; `size` s, m, l; `block`; `state` idle, loading, success; `iconStart`, `iconEnd`; `href` makes a link; `aria-pressed` gives the stamped look | `<Button variant="primary" iconStart={<Plus />}>Add course</Button>` |
| `IconButton` (Button) | `label` (required), `variant` (default ghost), `size`, `href` | `<IconButton label="Search"><Search /></IconButton>` |
| `useAsyncButton` | returns `{ state, run }`; the action returns `false` or throws when it failed | `<Button state={save.state} onClick={() => void save.run(submit)}>Save</Button>` |
| `TextInput` (Field) | `label`, `hint`, `error`, `optional`, `before`, `after` | `<TextInput label="Weight" name="weight" inputMode="decimal" after="%" error={errors.weight} />` |
| `TextArea`, `Select` (Field) | `label`, `hint`, `error`, `optional`; `Select` takes `<option>` children | `<Select label="Course" name="courseId"><option value="">No course</option></Select>` |
| `DateTimeInput` (Field) | the same, and `kind` date (default), time, datetime-local | `<DateTimeInput label="Date" name="date" kind="date" />` |
| `PasswordInput` | `label`, `hint`, `error` | `<PasswordInput label="Password" name="password" autoComplete="current-password" />` |
| `Checkbox`, `Switch` (Field) | `label`, `hint` | `<Switch label="Email reminders" checked={on} onChange={toggle} />` |
| `Field`, `describe` (Field) | for a custom control: `id`, `label`, `hint`, `error`, `optional` | `<Field id="x" label="Colour"><input {...describe("x", { error })} /></Field>` |
| `SegmentedControl` | `label`, `hideLabel`, `options` of `{ value, label, icon }`, `value` and `onChange` or `defaultValue`, `name`, `fill` | `<SegmentedControl label="View" options={views} value={view} onChange={setView} />` |
| `Tabs` | `label`, `items` of `{ id, label, href, icon }`, `current`, `fill`. Links, so the tab is in the URL | `<Tabs label="Course sections" current={tab} items={items} />` |
| `Card` | `as`, `material` card, cloth, sunken; `raise` s, m, l; `pad` none, s, m, l; `stack`; `notch` 0 to 7 (the course's pattern); `href` | `<Card notch={course.pattern} href={url}>...</Card>` |
| `RuledRow`, `DateCell` (RuledRow) | `as`, `title`, `meta`, `lead`, `trailing`, `href`, `done`; `date` as `YYYY-MM-DD` | `<RuledRow lead={<DateCell date="2026-12-28" />} title="Problem set 6" href={url} />` |
| `StatusTag` (Status) | `tone` quiet, normal, strong; `icon` (required); the words as children | `<StatusTag tone="strong" icon={<OctagonAlert />}>Past due</StatusTag>` |
| `Chip` (Status) | `icon`, `pattern`, `tone` plain, glass; `href`, `current` | `<Chip pattern={2} href="?course=x" current>MTH 201</Chip>` |
| `CoursePattern` | `pattern` 0 to 7, `size` s, m, fill; `label` only in the picker | `<CoursePattern pattern={3} size="m" label="Pattern 4" />` |
| `ProgressBar` | `label`, `hideLabel`, `value`, `max`, `valueText`, `mark` | `<ProgressBar label="Attended" value={18} max={24} valueText="18 of 24 classes" />` |
| `RollingNumber` | `value`, `decimals`, `prefix`, `suffix`. No script | `<RollingNumber value={82.8} decimals={1} suffix="%" />` |
| `Skeleton`, `Loading` (States) | `shape` line, block, round; `Loading` takes `label`, read aloud | `<Loading label="Loading your courses"><Skeleton className="w-1/2" /></Loading>` |
| `EmptyState`, `ErrorState` (States) | `title`, `children`, `actions`, `icon`, `level` 2 or 3 | `<EmptyState title="No courses yet" actions={<Button>Add a course</Button>} />` |
| `Dialog` | `open`, `onClose`, `title`, `description`, `children`, `footer`, `size` s, m, l. Focus goes to `data-autofocus`, then the first field, then the heading | `<Dialog open={open} onClose={close} title="Delete this course?" footer={buttons} />` |
| `Sheet` (Dialog) | the same without `size`. From the bottom on phones, from the right at 1024 px | `<Sheet open={open} onClose={close} title="Add">...</Sheet>` |
| `Popover` | `trigger` (spread its props on one button), `label`, `children` or a function that gets `close`, `side`, `align`, `onOpenChange` | `<Popover label="Notifications" trigger={(p) => <IconButton {...p} label="Notifications"><Bell /></IconButton>}>...</Popover>` |
| `Menu` (Popover) | like `Popover`, with `items`: `"rule"` or `{ label, icon, href or onSelect, disabled, strong }` | `<Menu label="Course actions" trigger={trigger} items={[{ label: "Edit", onSelect: edit }]} />` |
| `Tooltip` | `text`, `side`, one focusable child | `<Tooltip text="Search"><IconButton label="Search"><Search /></IconButton></Tooltip>` |
| `toast`, `Toaster` (Toast) | `title`, `description`, `tone` done, problem; `action` of `{ label, onClick }`; `duration` | `toast({ title: "Marked as done", action: { label: "Undo", onClick: undo } })` |
| `Disclosure` | `summary`, `children`, `defaultOpen` | `<Disclosure summary="How is this worked out?">...</Disclosure>` |
| `ThemeToggle` | `look` icon (top bar) or row (account menu, with On and Off) | `<ThemeToggle look="row" />` |
| `switchTheme`, `useIsDark` (themeSwitch) | for the search action; pass the pressed element so the reveal starts there | `switchTheme(event.currentTarget)` |

### components/motion
| Component | Props | Example |
|---|---|---|
| `Pop` | `as`, `kind` card, row, panel, rise; `group` animates each child in turn. Replays on every entry | `<Pop as="ul" group kind="row">...</Pop>` |
| `Tilt` | `max` degrees, 4.5 at most | `<Tilt><Card>...</Card></Tilt>` |
| `Parallax` | `scroll`, `cursor` in px | `<Parallax scroll={30}>...</Parallax>` |
| `GlidePill` | `active` key or null, `axis` x or y. First child of a `position: relative` element whose items carry `data-glide="key"` | `<GlidePill active="courses" axis="y" />` |
| `useReducedMotion`, `usePointerFine` (media) | return a boolean. `prefersReducedMotion()` and `isPointerFine()` are for event handlers | `const still = useReducedMotion()` |

### components/stamp
| Component | Props | Example |
|---|---|---|
| `DateStamp` | `date` as `YYYY-MM-DD`, `size` s, m, l, hero; `interactive` (leans; bands drag, fling and roll back); `rollIn` (once, on opening); `onStrike`; `label` (without it the stamp is hidden from screen readers); `ref` with `strike()` | `<DateStamp ref={stamp} date={today} size="hero" interactive rollIn onStrike={printMark} />` |
| `StampMark` | one word as `children`, `note`, `size` s, m, l; `animate`. A new `key` strikes again | `<StampMark key={n} note="28 Dec 2026">Done</StampMark>` |
| `StampPage` | `digits` ("404", or "-" for an empty band), `title`, `children`, `actions`, `links` | used by the 404 and error pages |
