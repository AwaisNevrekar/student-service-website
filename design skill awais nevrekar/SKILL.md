---
name: signature-ui
description: The owner's personal UI design and motion standard, distilled from their own prompts and corrections. This skill should be used whenever a user interface is designed, built, restyled or upgraded (a website, landing page, web app, dashboard or a single component), and before any work on visual design, layout, colour, typography, depth, animation, navigation, hover and focus states, theming, responsiveness, or loading, empty, error and 404 states. It gives the feel to aim for (bold, tactile, playful, still formal), colour and font rules with no fixed palette or typeface, motion rules and recipes, the mistakes already corrected once, and a self-check, so that the result lands in one pass.
---

# Signature UI

One self-contained file: use it as a skill, or paste it whole into a project's agent
instructions (the block above the title is skill metadata and can be dropped).

**The owner** is the person whose project this is. Text in double quotes is the owner's own
words, as typed. Every rule came from something the owner asked for, or something they sent back.

**Order of authority:** the owner's latest message, then the project's own written spec or brand
guide, then this file, then any outside reference (section 15).

**Three things this file leaves open on purpose:** the layout, the palette and the typefaces.
Each is decided fresh for every project, inside the rules below. Never carry a layout, a colour
or a font from one project into the next.

## 1. The feel

> "Make an insane website which should be really fun. It should be interactive. But still should maintain a bit of formality."

- **Not flat.** The first result the owner ever saw was pale, tidy and safe. Their answer:
  "thIs Ui Is WayYYY too flat. This is genuinely very bad." Depth, material, scale and movement
  are the baseline, not extras.
- **Fun comes from physics, scale and response:** things pop in, lean toward the cursor, squash
  when pressed, glide, and one subject is enormous. It does not come from clutter, neon, things
  that trail the cursor, or decoration that gets in the way of reading.
- **Formality comes from structure:** a strict grid and shared edges, only three colours,
  disciplined type, plain language, and a format taken from the project's own world (the
  documents, objects and rituals of its subject). The owner's spec: "'Simple' means less clutter,
  not fewer features."
- **Good motion, in the owner's words:** "smooth", "fluid", "fluency", "pop". **Bad motion:**
  "harsh", "brutal", "inconsistent". Aim for hard, springy entrances and fluid travel. Never a
  flash, a snap, a stutter or a late start.

Elements that carry this character (arrange them however the project needs): a floating glass
top bar with a current-page pill that glides, or the same treatment on whatever navigation the
project calls for; one huge subject that runs off the page; surfaces
that look like physical materials; blocks that pop in on scroll, every time; elements that react
to the cursor; a theme switch that reveals the new theme from the button; a strong closing moment
on each page; error pages designed with the same care.

## 2. Non-negotiables

1. Never flat: layered depth, material surfaces, one huge subject (section 7).
2. Exactly three colours, chosen by the owner's rule, accent used sparingly (section 5).
3. Layout is free and chosen per project (section 4).
4. Light and dark themes, contrast measured in both. Hover, active and focus always raise contrast.
5. Motion uses transform and opacity only, causes no layout shift, and can always be interrupted (section 8).
6. Reduced motion: movement off, simple fades stay. Touch: parallax, tilt and cursor effects off.
7. Every action answers within 400 ms, visibly at once. An animation that plays only sometimes
   is a bug: count it, do not eyeball it.
8. The main navigation (a top bar, a side bar, a tab bar) never reloads between pages; its
   current-item indicator leaves on the click and glides (section 9).
9. Scroll animations replay each time. Anything that opens also animates closed.
10. Designed for phones from 360 px up to ultra-wide, and checked with real, long content.
11. Proper 404 and error pages; loading and empty states on every view.
12. Nothing trails the pointer. No WebGL or shader background unless the owner asks.
13. No placeholder text or invented facts. Verify before showing; say plainly what was not verified.

## 3. How to work: one pass

The owner first worked in phases with a stop after each. They now want the result in one shot.
**Keep the order, drop the stops:** run these steps as an internal checklist, straight through,
and report once at the end. Commit after each step where the project uses version control, so
any step can be undone.

1. **Audit:** framework, pages, components, styles; what to change, add or remove; where each principle fits.
2. **Read the project:** brand assets, real content and its worst cases, audience, tone, constraints.
3. **Concept:** the project's own format, its one subject, its materials.
4. **Direction:** three colours and a font pairing as tokens for light and dark, contrast measured.
5. **Foundation:** tokens, theme switch, type scale, spacing, shadows, radii, focus ring, tap targets.
6. **Layout and states:** 360 px to ultra-wide; loading, empty and error states; 404.
7. **Motion and interaction.**
8. **Check and report** (section 14).

**Pause to ask only when:**
- The owner asked to choose a direction, or two directions are equally valid and a wrong guess
  means a rebuild. Ask once, at the start, with **two** directions: each a small mock of real
  interface (bar, heading, button, card) in light and dark, already using the material and depth
  rules, with measured contrast, a one-line reason, and a recommendation. Never flat swatches or
  a pale, safe-looking option: the owner once picked one from a flat preview and rejected it once built.
- A fact is missing that must not be invented (real numbers, names, dates, links).
- A step leaves the machine: pushing, publishing, deploying. Ask each time; one yes covers one push.
- A feature would need a server, an account, a key or a paid service.

Otherwise decide, proceed, and list the decisions so the owner can reverse any of them. Pages,
sections, content and features may be added, removed or changed when it improves the result;
every such change is listed in the summary.

**When feedback arrives:**
- Restate it as a numbered list, fix every point, and give the cause of each in one line.
- Something works only sometimes: reproduce it and count (say six tries), fix the cause, count again.
- An earlier version was smoother: find exactly what changed and restore that behaviour, not a lookalike.
- When the owner questions a choice ("if you can explain why you made those changes ... then
  keep it, or you can change it"), give an honest view: keep it with a reason, or change it.
- When asked for an opinion, give a recommendation and the reason.
- Stills cannot show how motion feels. Measure positions and timings, say so, and ask the owner to try it.

**The closing report** is short and in simple language: what was changed, added and removed; a
pass/fail table with numbers; which principle is used where, and which were skipped and why;
what was not verified; the changed files.

## 4. Layout is free

**The layout is not part of this standard. Choose it for each project and change it freely
when the content calls for it. Do not reuse one layout across projects, and do not copy the
layout of a reference site.** Two projects built from this file share a character, not a structure.

- **Build the project's own format.** Take structure and vocabulary from the project's subject.
  Asked whether to keep following a reference site or do something better, the owner chose their
  own format. A format built for a site full of photographs leaves empty boxes on a site with none.
- References lend energy and technique, never layout, assets or text. Show real interface
  fragments and diagrams, not stock illustration.

What still holds for every layout:

**Screens**
- Responsive from 360 px. Check 360, 390, 768, 1024, 1440 and an ultra-wide width (about 2560).
  No sideways scroll at any of them.
- "Also make it optimized for a mobile UI as well." A phone layout is designed: buttons stack
  full-width, menu rows are tall (about 56 px), nothing depends on hover.
- Tap targets: at least 44 px on touch, 40 px with a mouse, never under 24 px. Grow the hit area
  of small standalone links without moving the text. Links inside a sentence are exempt.
- Respect phone safe areas. Use `svh` / `dvh`, not `100vh`. Inputs are 16 px or larger on phones.

**Edges and spacing**
- Left and right content edges are equal. Everything aligns to a grid, a baseline or an edge.
  Nudge by a pixel when it looks better to the eye.
- Blocks that stack share the same outer edges and corner radius. The owner, about a card that
  sat small and centred under a full-width header: "have the ... box borders match the outside
  borders, or at least be close to matching them".
- A 4 / 8 px spacing scale, as tokens. Space between siblings comes from `gap` on the parent; a
  rule that needs two elements to be direct neighbours breaks when the build puts something between.
- Airy means uncluttered, not empty. Two sections meet, so the gap between their contents is
  double the section padding: cap it near 4.5 rem (about `clamp(2.75rem, 5vw, 4.5rem)`). The
  first section under a page header needs less. Headers take the height of their content, so
  short pages do not stack into dead space.

**The first screen**
- The main thing on a page is fully visible without scrolling on a laptop, and it fills the
  space: "fit the whole page with some to spare" (about 16 to 30 px spare under it). Do not
  solve it by shrinking the block into a small card.
- Recipe: on landscape screens the header and the featured block share one grid with rows
  `auto 1fr` and `min-height: min(calc(100svh - var(--header-h)), 58rem)`. Measure at 1024x700,
  1280x620, 1366x650, 1440x790, 1536x730 and 1920x950. Phones and upright tablets keep the
  natural height.
- The hero subject must never push the headline off the first screen or sit behind it.

**Real content**
- Build and look at the pages with the real content source before calling them done. Sample
  content hides problems: a featured block once failed to appear and a picture overflowed, because
  the real data had a different category, a longer title, a long paragraph and another logo shape.
- Test worst cases: long names, huge counts, empty lists, one item, missing images, odd numbers
  of cards (four cards sit two by two, not three and one).
- Never derive a display value by trimming a title. Use a structured field.
- A recurring element (a plate, a badge, a thumbnail) has one design everywhere. A small one is
  an exact scaled copy of a large one, and nothing important is cropped.

**Reading and stability**
- A list must read at first sight. The owner on one that did not: "It's hard to read on the
  first sight. Like it's very jumbled up." Give each kind of information its own position, colour
  and size: one ruled row per group, small labels above values, names coloured apart from titles.
- Each fact appears once per page. Body text runs about 60 to 80 characters wide.
- Zero layout shift: explicit image sizes, font fallbacks matched to the web font's width, space
  reserved for anything that arrives later. Fix the cause, not the symptom.
- Reserve the scrollbar's space (`scrollbar-gutter: stable`) so locking scroll never jolts the page.
- Filters, tabs and open panels live in the URL, so Back, refresh and sharing work.

## 5. Colour rules

No palette is given here, and none is carried over from another project. Derive one per project
with the owner's rule:

> "pick 3 distinct colours. start with 2. one neutral and one coloured. make sure one is dark and one is light. they are your background and your typography. and for the third colour, take the colour you just picked and turn atleast 120 degrees on the colour wheel. That is your accent colour. use it sparingly, only on a subject or to highlight a specific word or buttion."

1. **Two base colours:** one neutral, one coloured; one light, one dark. Background and type.
2. **Accent:** the coloured base turned at least 120 degrees round the colour wheel.
3. **Accent is rare.** It is a fill, placed on purpose: on the subject, behind one highlighted
   word, on the single most important button in view, and on the current-page indicator. It gets
   its own measured label colour. Rules and ornaments stay neutral so it shows only where it was put.
4. **Three colours only.** Raised, sunken, soft and muted tones are steps of the two base
   colours, never a new hue.

**Choosing them.** Start from what the project already owns (a brand colour, its subject, the
materials of its world) and give each colour a reason: chosen for this product, not a generic
landing page. If the brand fixes one colour, make it the coloured base and derive the rest.

**Light and dark.** Both themes exist. The two base colours swap roles between them; the accent
stays. Follow the system by default, with a remembered switch (section 10). Set `color-scheme`
and the browser's `theme-color` so the browser's own parts match. A panel of a different material
carries its own scoped token set, so everything inside adapts.

**Tinting.** Borders, shadows and secondary text lean toward the base colour's hue, never plain
grey. Surfaces are materials, not flat fills (section 7).

**Contrast is measured, never judged by eye.**
- WCAG AA in both themes: 4.5:1 for text, 3:1 for non-text such as the focus ring. Also check
  APCA (about Lc 75 for body text, 60 for large and interface text, 45 for muted labels).
- Keep a small script that computes every token pair and fails on a miss. Then audit the real
  rendered pages in both themes and report the lowest ratio found.
- Check text on glass against the darkest and the lightest thing that can pass behind it. An
  audit reads colours, not textures: look at text over textures and over the subject as well.
- Hover, active and focus have more contrast than the resting state. Every button variant sets
  its own hover fill and hover label colour; a shared hover rule once painted a fill under a
  label of the same colour and the text vanished in both themes.
- Status is never shown by colour alone.

All colours are tokens (`--bg`, `--bg-elevated`, `--bg-sunken`, `--ink`, `--ink-soft`, `--ink-muted`,
`--line`, `--accent`, `--accent-ink`, `--focus`, `--glass-bg`). Components never hold a raw colour value.

## 6. Typography rules

No typeface is named here. Pick the pairing per project.

- A deliberate pairing chosen for this product: at most two families, display and text.
- Type is part of the scale of the design. Headings are large, heavy and tightly tracked; line
  height near 1.0 for the largest, about 1.6 for body text.
- A second voice in headings works well: one phrase in the contrasting italic face, or one word
  behind the accent highlight. One per view.
- A fluid scale with `clamp()`: the main heading from about 38 px on phones to about 72 px on
  desktop; body text 16 to 17 px; nothing under 13 px.
- One consistent small-label style. `text-wrap: balance` on headings, `pretty` on paragraphs.
- Tabular numbers wherever numbers change or are compared. Dates and numbers in the reader's locale.
- Host the fonts with the project. Preload only the critical above-the-fold files. Give each a
  fallback adjusted to its measured width so lines do not re-wrap when it arrives.
- Plain, friendly language. Numbers and statuses readable at a glance.

## 7. Depth and material

**Layers.** Build every screen as a stack: the page material, sheets and cards raised off it,
glass floating above (top bar, chips, menus), and the subject.

**Materials.**
> "use physical textures over digital backgrounds. avoid solid colours and gradiesnts and use physical materials like paper, concrete and glass."

- Give the page, the cards and the big panels a physical surface that suits the project (paper,
  concrete, stone, fabric, metal, wood, glass). The two themes can use different materials.
- Make textures in code so nothing is downloaded: an inline SVG with a fractal-noise filter
  (`feTurbulence`, base frequency near 0.8, 2 to 4 octaves, tiles stitched), lit with
  `feDiffuseLighting` for relief, tinted toward the base colour with `feColorMatrix`, used as a
  tiling `background-image` over the `background-color`.
- Keep them quiet; check for visible repeats or streaks. Bands of a page keep the material and
  shift only in tone.

**The subject.**
> "Have a subject. Make the subjedct huge, take the subject and blow them up so they extend beyond the page."

- One subject per project, taken from its world, drawn so large that the page edges cut it off.
- It is interactive: it leans toward the cursor, turns with the scroll, and where it makes sense
  can be dragged, with fling and rubber-banding. It may carry the accent.
- It must not hurt the text: keep it clear of the headline, fade it where text sits on top, and
  draw it lighter on small screens.
- Inner pages echo it cheaply, for example the page's name as a giant word that runs off the
  header panel and drifts with the cursor and the scroll.

**Shadows, borders, corners.**
- Prefer a soft semi-transparent shadow or hairline over a hard solid border.
- Every shadow has at least two layers: a tight contact shadow and a wide soft one pulled in
  with negative spread. Raised surfaces add a 1 px ring and a faint top highlight.
- Nested corners are concentric: inner radius = outer radius minus the gap, never larger.
  Buttons and the top bar are full pills.

```css
/* --shade: the dark base colour in the light theme; black at about 30% and 60 to 75% in the dark theme.
   --sheen: a faint white top edge. */
--line:     color-mix(in srgb, var(--ink) 13%, transparent);            /* --line-strong: 24% */
--shadow-s: 0 1px 1px color-mix(in srgb, var(--shade) 6%, transparent), 0 2px 4px color-mix(in srgb, var(--shade) 6%, transparent);
--shadow-m: 0 1px 2px color-mix(in srgb, var(--shade) 7%, transparent), 0 12px 28px -14px color-mix(in srgb, var(--shade) 28%, transparent);
--shadow-l: 0 2px 6px color-mix(in srgb, var(--shade) 8%, transparent), 0 32px 64px -28px color-mix(in srgb, var(--shade) 40%, transparent);
.card { box-shadow: 0 0 0 1px var(--line), var(--shadow-m), inset 0 1px 0 var(--sheen); }
```

**Glass.** "have more glassmorphism in the top bar."
- The top bar, small chips and the phone menu are frosted glass: the page colour at about 78 to
  86 percent, `backdrop-filter: blur(22px) saturate(1.8)` (14 px and 1.5 for chips), a 1 px
  light inner edge with a sheen along the top, a soft shadow and a faint grain.
- The fill is opaque enough that text on it keeps 4.5:1 over anything that scrolls beneath.

**No WebGL by default.** A WebGL fluid background was specified, built, then removed: "I don't
really need the WebGL, so you can remove it." Get richness from materials, the subject and
motion. Add a GPU effect only on request and only where it earns its cost: never on a busy
screen, idle when nothing moves, at most four contexts, with a CSS fallback on touch, with
reduced motion and on weak devices.

## 8. Motion

### 8.1 Hard rules

> "All motion: transform and opacity only, no layout shift, off or simple fades for reduced motion, parallax off on touch."

- Animate `transform` and `opacity` only. Never write `transition: all`. The one exception is a
  disclosure that has to push the content below it (section 10).
- **Reliable.** Do not build on a browser feature that can silently skip. Cross-document view
  transitions were measured dropping five navigations out of six.
- **Interruptible.** "every animation can be stopped or reversed mid-way by a new action, with
  no jumps." Use transitions or the Web Animations API so a new input continues from the current
  position. Never restart from the beginning; never ignore a click while something is moving.
- **Both ways.** What animates open animates closed, the same way, every time.
- **Instant.** Pressed states are immediate and the answer to any action starts within a frame
  or two. Never wait for the network before starting the animation that answers a click.
- **On the compositor.** Anything that moves while a page loads is transform-only, so loading
  cannot stall it.
- **Idle when still.** Frame loops ease toward a target (`value += (target - value) * 0.1`) and
  stop themselves once the difference is tiny.
- Transform origins sit where the motion physically starts. In grouped motion decide what leads,
  what follows and what stays still. Entering things ease out; exits are quicker than entrances.
- Do not animate actions triggered by keyboard shortcuts. Delay only the first tooltip in a group.
- Keep the main thread free: read all positions before writing any, give each page-setup its own
  task, avoid selectors that test every element.

### 8.2 Reduced motion and touch

Reduce, do not remove: movement goes, colour changes and short fades stay. Parallax, tilt,
cursor reactions and custom cursors are off on touch (scripts also check
`event.pointerType === 'mouse'`). Fix sticky hover states and tap-highlight flashes on phones.

```css
@media (hover: hover) and (pointer: fine) {      /* hover movement, tilt, custom cursor: mouse only */
  .card:hover { transform: translateY(-6px) rotate(-0.4deg); }
}
@media (prefers-reduced-motion: reduce) {
  :root { --press-scale: 1; }
  html { scroll-behavior: auto; }
  .card:hover { transform: none; }               /* its colour and shadow change stay */
  .enters { animation: fade 300ms ease both; }   /* a fade replaces the movement */
}
```

### 8.3 Easing and timing

```css
--ease-out:      cubic-bezier(0.23, 1, 0.32, 1);     /* entering, leaving, hover */
--ease-in-out:   cubic-bezier(0.77, 0, 0.175, 1);    /* travelling across the screen, big reveals */
--ease-drawer:   cubic-bezier(0.32, 0.72, 0, 1);     /* sheets and drawers */
--ease-pop:      cubic-bezier(0.34, 1.56, 0.64, 1);  /* springy entrance with overshoot */
--ease-pop-soft: cubic-bezier(0.34, 1.36, 0.64, 1);  /* the same, gentler: menus, page contents */
--ease-settle:   cubic-bezier(0.22, 1, 0.36, 1);     /* a big panel settling, no overshoot */
--ease-gentle:   cubic-bezier(0.45, 0, 0.15, 1);     /* accordions: soft start and soft finish */
--dur-press: 120ms;  --dur-fast: 150ms;  --dur: 220ms;  --dur-slow: 400ms;
--press-scale: 0.97;                                 /* cards 0.985, small round toggles 0.9 */
```

| Motion | Timing |
|---|---|
| Press; hover and colour | 120 ms; 150 ms |
| Pop-in on scroll | 760 ms transform with overshoot, 360 ms opacity |
| Stagger | 80 ms per item (110 ms for list rows), capped at 8 items; menu rows 45 ms |
| Page opening | panel settles in 620 ms; contents rise 700 ms at 140, 220, 300 ms delays |
| Top-bar indicator | 420 to 560 ms, growing with distance |
| Phone menu | opens 460 ms with a soft overshoot; closes 220 ms |
| Accordion | opens 600 ms; closes 460 ms |
| Rolling digit | 900 ms ease-out, 70 ms later per place |
| Theme reveal; shared element | 700 ms; 560 ms, both ease-in-out |

### 8.4 The principles and where each belongs

> "Don't force every one onto every page; use each where it helps the user."
>
> "you dont need to use everything i gave u for ui. use only whats required."

A toolbox, not a checklist. Use a principle where the project has a real place for it. Never add
a feature only to give a principle somewhere to live (a form was once added partly to host two
of these, and the owner had it removed). List the ones skipped, with the reason.

| Principle | What it means | Where it belongs |
|---|---|---|
| Rolling numbers | Counts roll up digit by digit when they appear | Real statistics, counts, countdowns. On an update only the changed digit rolls. Tabular digits; a hidden plain copy for screen readers. Never invent figures to have something to roll |
| Staggering | Items in a group enter one after another | Hero lines, cards, list rows, menu rows |
| Exaggeration | Key moments get bigger, bolder motion | Hero entrance, main call to action, success |
| Shared element | An element on two screens travels between them | Card to detail, thumbnail to full view. Only where it runs reliably |
| Origin awareness | Things grow from what opened them | Menus, popovers, modals; the theme change spreading from its switch |
| Morph | Icons and buttons change shape into the next state | Menu to close, sun to moon, plus to minus, copy to tick, button to loader to tick |
| Scroll snap | Clean snapping into place | Carousels and true full-screen sections. Not whole reading pages |
| Squash and stretch | A small give on press and drop | Buttons, cards, anything struck or dropped |
| Rubber banding | Dragging past an edge resists and springs back | The draggable subject, carousels, sheets |
| Fling | Drag keeps its release speed and glides to a stop | The same surfaces |
| Labor illusion | Show the steps of a longer action | Real waits only: sending, saving, exporting. Steps appear in a reserved space |
| Doherty threshold | Answer within 400 ms; instant feedback first | Everything. Spinners wait 150 to 300 ms before showing, then stay at least 300 to 500 ms |
| Anticipation | A small wind-up before a big move | Menu bars pinch before crossing; an object pulls back before it strikes or slides |
| Skeleton screens | Placeholders match the final layout | Images, anything loaded late, digits that keep their width |
| Fitts's law | Main actions are large and easy to reach | 44 px targets, whole cards and rows clickable, full-width buttons in the thumb zone on phones |
| Von Restorff | One action per section clearly stands out | The single accent button in view; the accent pill for the current page |
| Change blindness | Briefly highlight what changed | A status that flips, a copy confirmation, a changed digit |
| Interruptible motion | Stop or reverse mid-way, no jumps | Everything that opens, slides, drags or tilts |
| Peak-end | The best moment and the last moment feel great | The hero is the peak; every page ends on a strong closing moment; success states |

Also wanted: cursor parallax and tilt on hero elements and cards, sticky sections, reading-progress bars.

### 8.5 Scroll animations that pop, and replay

> "have hard animations aswell. like scroll down animations and everything should jut pop."
>
> "if I scroll down and scroll up, then ... if I scroll down without refreshing the page, the animations should still be there."

- Blocks below the fold pop in with real travel and a springy overshoot, staggered within their
  group. Not a timid uniform fade: vary the entrance by content (cards pop up with a slight
  alternating tilt, list rows step in from the side, big panels settle).
- **Replay:** once a block is completely below the screen again it is re-armed, so it pops on
  the next scroll down. Blocks that leave off the top stay visible, so scrolling up never shows
  a gap. Rolling numbers replay the same way.
- What is on screen at load is never hidden first. Without scripts nothing is hidden. Use
  transitions, not keyframes, so a fast scroll back and forth retargets.

```css
[data-pop='out'] { opacity: 0; transform: translateY(56px) scale(0.9) rotate(var(--pop-tilt, 0deg)); }
[data-pop='in']  { opacity: 1; transform: none;
  transition: transform 760ms var(--ease-pop) var(--pop-delay, 0ms),
              opacity 360ms var(--ease-out) var(--pop-delay, 0ms); }
/* Reduced motion: 'out' drops its transform, 'in' keeps only a 300ms opacity fade. */
```
```js
const enter = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (e.isIntersecting) e.target.dataset.pop = 'in';
}), { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
const rearm = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (!e.isIntersecting && e.boundingClientRect.top > 0) e.target.dataset.pop = 'out'; // fully below
}));
const tops = items.map((el) => el.getBoundingClientRect().top);        // read everything first
items.forEach((el, i) => {                                              // then write
  el.style.setProperty('--pop-delay', `${Math.min(indexInGroup(el), 8) * 80}ms`);
  if (tops[i] >= innerHeight * 0.92) el.dataset.pop = 'out';            // leave what is on screen alone
  enter.observe(el); rearm.observe(el);
});
```

## 9. Navigation and page changes

**The main navigation stays put.** The owner's own choice is a floating glass top bar, and the
rules below are written for one. If a project is better served by a side bar or a tab bar, build
that instead and apply the same rules to it: it persists, and its current-item marker glides.

> "Whenever i click something on the top bar, why does the entire top bar refreshes?"

- It is the same element before and after a page change, never torn down and redrawn. Use what
  the stack offers: a shell or layout component in an app framework, or a client-side router
  that keeps a persisted element in a multi-page site.
- The cost: scripts no longer start fresh on each page. Each one sets itself up for the new page
  and tidies up before the old one is swapped. The theme survives the swap, the new page's title
  is announced to assistive technology, and the scroll returns to the top.

**The current-page indicator**

> "the top bar, when u go to the next page the thing should slide accross. and the thing wi=hich shows which page you on should a lil more defined."

One solid accent pill behind the current label, clearly defined. The owner sent it back four
times ("sometimes it will animate, sometimes it won't"; "we have lost the fluency ... This is too
harsh. That was really smooth."; "it's very brutal. I miss those fluid animations ... if you
clicked another tab, it would go directly to that tab."). It must:

1. **Leave on the click**, within a frame or two (20 to 55 ms measured), before the next page arrives.
2. **Go directly to the clicked tab**, every time: six clicks, six glides.
3. **Glide like fluid:** the leading edge eases faster than the trailing edge, so the pill
   stretches in flight and settles with no bounce.
4. **Move by transform only.** Draw it as three pieces (two round caps and a middle scaled along
   x) so it changes length without squashing its ends. Never animate `left`, `right` or `width`:
   that read as "gone" and "brutal".
5. **Turn mid-flight:** a second click sends it on from wherever it is.
6. **Not shift the bar:** each label reserves the width of its bold state, and changes colour as
   the pill arrives, not before.
7. Fade out on pages with no tab and return on Back; re-place itself on resize and when fonts
   load; jump straight to place with reduced motion. Without scripts the current link wears the pill.

If a page swap lifts the bar out of the document for an instant, CSS transitions on it die; Web
Animations survive and can be resumed from the same moment.

```js
// from, to: { l, r } = left and right edge of the pill in px; cap = height / 2. draw(edges) returns
// three transforms: left cap translate(l) | middle translate(l + cap - 1) scaleX((r - l - height + 2)
// / baseWidth), origin left | right cap translate(r - cap). The 1px overlaps hide any hairline.
function glideFrames(from, to, draw, steps = 40) {
  const forward = to.l + to.r > from.l + from.r;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const lead = 1 - (1 - t) ** 4;        // the front edge arrives sooner
    const trail = 1 - (1 - t) ** 2.6;     // the back edge follows: stretch, then settle
    return draw({ l: from.l + (to.l - from.l) * (forward ? trail : lead),
                  r: from.r + (to.r - from.r) * (forward ? lead : trail) });
  });
}
// For each piece p: el.animate(frames.map((f) => ({ transform: f[p] })),
//   { duration: 420 + Math.min(140, distance * 0.28), easing: 'linear' })
// Start on the navigation-start event (the click), not after the new page is in. To turn
// mid-flight, read each piece's current transform, cancel, and glide again from there.
```

**The page change itself feels like a plain page load.**
- The new page simply appears. Its opening block settles in and its contents rise one after
  another, on plain load keyframes, so it happens the same way every time.
- No cross-fade of the whole page: "too harsh".
- Never let a glass bar be captured as its own layer in a view transition: it loses its backdrop
  blur for the length of the transition, so the bar flickers.
- A view transition freezes the picture while pages swap, and anything in flight stalls and
  jumps. Use one only between two pages that share a morphing element; skip it everywhere else.

**The phone menu** is a glass sheet that grows out of the menu button, which stays on top and
morphs into a close icon. Rows arrive one after another and leave together, faster. A press
mid-way reverses it. Focus stays inside (the button counts), Escape closes it and returns focus,
the page behind neither scrolls nor jumps sideways, and it closes on navigation and when the
window grows to desktop width. The current page wears the same accent marker as on desktop.

## 10. Interaction details

**Cursor.** "Have something to move with the cursor."
- The page reacts to the pointer: the subject leans, cards tilt a few degrees (about 4.5 at
  most) while their contents drift the other way, giant words slide. Each eases toward its
  target and stops by itself. Mouse only.
- **Nothing follows the pointer around.** "i dont like that circle thing. like the circle thing
  which moves around." No ring, dot or blob trailing the cursor.
- A custom pointer is fine as a native CSS cursor themed to the project, shown only over things
  that can be pressed, with a pressed state. The system arrow and text caret stay everywhere
  else, so text can still be selected. A small mark may flash where a click lands.

**Hover, press, focus.**
- Hover lifts cards, nudges arrows and raises contrast. Hover movement exists only for a mouse.
- Press squashes at once and releases with the same ease.
- One focus ring everywhere: 2 px, offset 2 px, following the element's own corners, drawn as an
  outline, never animated. Visible on every stop and never hidden under a sticky bar (set
  `scroll-padding-top`). A skip link comes first. Everything works by keyboard.
- Whole cards and rows are clickable where they lead somewhere.
- Drag and swipe follow the finger exactly and keep their release speed. Each has a click or
  keyboard alternative.

**Dropdowns and accordions.** "It just drops down too harshly, and then if I click it again, it
won't have that same animation again."
- Open and close both animate, identically, every time, with a gentle start and finish (about
  600 ms to open, 460 ms to close, `--ease-gentle`).
- A press mid-way reverses from where the panel is. The icon (plus to minus) answers at once.
- Recipe: on a press, read the panel's current height (even mid-animation) and cancel the
  running animation. Set the final state for an instant to read the destination height, keep the
  panel open while it moves, clip its overflow, and animate `height` between the two values with
  the Web Animations API while the content fades and slides. On finish apply the final state,
  unless a newer press took over.
- This is the one place a layout property may be animated. With reduced motion the native
  instant toggle is left alone.

**Theme switch.** The owner on a plain toggle: "the light and dark theme swith is not done properly."
- Follow the system until the visitor chooses; remember the choice; choosing the same as the
  system goes back to following it. The choice survives page changes.
- Resolve the theme before first paint with a tiny inline script, so the wrong theme never flashes.
- The icon morphs (sun to moon) and the new theme spreads in a circle from the switch. Where the
  browser cannot do that, or with reduced motion, it changes at once. A double press reverses cleanly.

**Forms, when a project has them.** Every control has a label. Errors sit next to their field
and the first one takes focus. Never block typing or paste, and do not pre-disable the submit
button. Buttons keep their label while loading. Warn before leaving with unsaved changes. Confirm
destructive actions or offer Undo. Server writes finish in under 500 ms. Use a vetted library for
things like toasts rather than a hand-rolled one.

## 11. States and pages every project needs

> "Have a proper 404 page. Have proper encountered error pages."

- **404:** designed like the rest of the site, not a default. A full-screen panel in the page's
  material, a giant 404 numeral that reacts to the cursor like the other big elements, one
  friendly line in the project's own vocabulary, a button home and links to the main pages.
  Buttons stack full-width on phones. An unknown address must actually land on it.
- **Error page** (something went wrong): the same design with a Try again button. On a static
  host, say that the host has to be set to serve it.
- **Every view** has loading, empty, sparse, dense and error states. Skeletons match the final layout.
- Empty states say honestly what will appear. No placeholder text or invented details.
- With scripts off, the content is still all there.

## 12. Mistakes the owner already had to correct. Do not repeat them

1. Delivering a pale, flat, safe design first.
2. Using gradients and flat fills, instead of materials, to suggest depth.
3. Adding a circle that trailed the cursor.
4. Following a reference site's format instead of building the project's own.
5. Trying to use every principle, and adding a feature just to host one.
6. A top-bar indicator that animated only some of the time.
7. The same indicator starting late or animating layout properties, so it read as missing or brutal.
8. A top bar that reloaded on every click.
9. A whole-page cross-fade, and a glass bar that flickered during it.
10. Scroll animations that played once and never again.
11. A dropdown that snapped open and did not animate shut.
12. Treating the phone layout as an afterthought.
13. A default 404 and no error page.
14. A hover state that made a button's label invisible.
15. A recurring image cropped differently in different places.
16. So much padding that short pages became dead space.
17. Building a heavy WebGL effect nobody needed.
18. A key card that had to be scrolled to be seen whole; then over-correcting into a small
    centred card whose edges matched nothing.
19. Testing only with sample content, so real titles overflowed and a featured block never showed.
20. A list where two kinds of information looked alike and read as a jumble.
21. The same information shown twice on one page.
22. Two stacked panels touching, because spacing depended on them being direct neighbours.
23. A hero subject that pushed the headline off the first screen on tablets.
24. Showing a direction as flat swatches, so the choice did not predict the built result.
25. A texture with visible streaks, and scripts that ran as one long task on slow phones.
26. A page that jumped sideways when the menu locked scrolling.

## 13. Where instructions conflicted, and what won

Later feedback overrides earlier instructions.

| Earlier | Later | Rule now |
|---|---|---|
| The first written spec: "light, airy, simple and calm", a few quiet moments | "WayYYY too flat"; "hard animations"; "insane ... really fun ... interactive" with "a bit of formality" | Bold, tactile and playful inside a formal structure. The spec's "less clutter" stays; "calm" does not |
| Apply the whole list of principles | "use only whats required" | A toolbox. Use what has a real place; report what was skipped |
| "Work in phases and stop after each one for my OK" | "it would one shot a design" | Same order, one pass, pause only for the cases in section 3 |
| A WebGL fluid layer on the hero | "I don't really need the WebGL" | None by default |
| "Have something to move with the cursor" | "i dont like that circle thing" | The page reacts to the cursor; nothing trails it |
| Take inspiration from a reference site | Chose their own format | References give energy, never layout |
| A transition between pages | "This is too harsh." | A page change looks like a plain load |
| Indicator moved when the new page arrived | "it would go directly to that tab" | It leaves on the click |
| The spec's "airy", read as large padding | "padding from top is a little too much" | Uncluttered, with moderate, capped spacing |
| "make it a little bit shorter" (to fit the screen) | "this is very small"; "fit the whole page with some to spare" | Fill the first screen and share the page's edges |
| Transform and opacity only | A smooth dropdown that pushes content | One exception: a disclosure's measured height |
| "Don't fade in every section" | "everything should jut pop", and replay | Blocks pop in, staggered and replaying, varied by content |

## 14. Self-check before showing the work

Run all of it. Report numbers, not impressions.

- [ ] Build and type check pass. No console errors, no missing files.
- [ ] Every page in both themes. No flash of the wrong theme on load. Theme survives navigation.
- [ ] Contrast script: no failing pair. Rendered pages audited in both themes, lowest ratio
      reported. Text on glass checked over the darkest and lightest thing behind it.
- [ ] Every button variant hovered, pressed and focused in both themes; every label stays readable.
- [ ] 360, 390, 768, 1024, 1440 and about 2560 px wide: no sideways scroll. First-screen blocks
      measured at the laptop sizes in section 4. Tap targets at least 44 px on touch.
- [ ] Keyboard: logical order, a ring on every stop, nothing under the top bar, skip link works,
      Escape closes the menu and returns focus.
- [ ] Reduced motion emulated: no movement, fades remain. Touch emulated: no parallax, tilt,
      custom cursor or stuck hover.
- [ ] Each top-bar tab clicked at least six times: the pill glides every time, starts on the
      click, and turns when another tab is clicked mid-flight. The bar is the same element after.
      Back and forward work, and scripts still work after a page change.
- [ ] Scrolled down, up and down again: animations replay; no blank gaps when scrolling up.
- [ ] Everything that opens: opened, closed, and reversed mid-way.
- [ ] Main interactions timed: all under 400 ms. Nothing requests frames while the page is still.
- [ ] Layout shift is zero. Performance score at least 90 on the landing page in a mobile test.
- [ ] Built with the real content source; long names, empty lists and odd counts tried.
- [ ] An unknown address shows the 404. The error page renders.
- [ ] No placeholder text, no invented figures, no fact shown twice.
- [ ] Only three colours in use; the accent appears only where it was placed on purpose.
- [ ] Layout, palette and fonts were chosen for this project, not copied from another.
- [ ] The report lists what was not verified (how the motion feels, real phones, other browsers).

## 15. Further reading (optional)

The owner's three outside references. This file wins wherever they differ.

- https://github.com/leonxlnx/taste-skill
- https://github.com/emilkowalski/skills/
- https://vercel.com/design/guidelines
