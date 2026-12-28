# Design tokens

Values live in `styles/tokens.css`, the only file with raw colours. Check them with `npm run contrast`;
after a change run `npm run contrast -- --write` to refresh the results at the end of this page.

## Three colours

| Colour | Value | Job |
|---|---|---|
| Neutral | `#F7F9FC`, cool near-white | Card stock in light, ink in dark |
| Plum | `#2E0F2B` | Ink in light, book cloth in dark |
| Accent | `#D4F73B`, highlighter | The stamp's bands, the current page, one button in view |

Every other tone is a step of the first two. Light and dark swap them; the accent never changes.
There is no red, amber or green: a status is an icon, words and tone.

## Colour tokens

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#dfe4ec` | `#260d24` | The desk, the page |
| `--bg-elevated` | `#f7f9fc` | `#3b1a38` | Cards, panels, inputs |
| `--bg-sunken` | `#cfd6e1` | `#190617` | Wells, tracks |
| `--bg-hover` | `#ffffff` | `#210a1f` | A paper-coloured control under the pointer |
| `--ink`, `--ink-soft`, `--ink-muted` | `#2e0f2b`, `#533450`, `#644a62` | `#f4f6fa`, `#d9d0dd`, `#c2b4c7` | Text. All three pass 4.5:1 everywhere, glass included |
| `--solid`, `--solid-hover`, `--solid-ink` | `#2e0f2b`, `#1a0718`, `#f7f9fc` | `#f4f6fa`, `#ffffff`, `#2e0f2b` | Filled shapes and their label |
| `--accent`, `--accent-hover`, `--accent-ink` | `#d4f73b`, `#e3ff57`, `#2e0f2b` | the same | Accent surface and its label. Never accent text on paper |
| `--focus` | `#2e0f2b` | `#f4f6fa` | Focus ring |
| `--line`, `--line-strong` | ink at 13%, 24% | the same | Decorative rules. Too faint to be the only edge of a control |
| `--line-control` | ink at 55% | the same | Borders of inputs, checkboxes and switches (3:1) |
| `--glass-bg` | `#f7f9fc` at 82% | `#2e112b` at 84% | Bars. Built from `--glass-base` and `--glass-fill` |
| `--scrim` | plum at 62% | the same | Behind dialogs |
| `--sheen`, `--edge`, `--gloss`, `--gloss-strong` | | | Lit top edge, card thickness, highlights |
| `--shade`, `--shade-tight`, `--shade-mid`, `--shade-wide` | | | Shadow colour and strengths. Use `--shadow-s`, `-m`, `-l` instead |
| `--stamp-1..4`, `--stamp-mark`, `--steel-1..3` | | | Only for the date stamp |
| `--tex-page`, `--tex-card` and `-size` | stone, card stock | book cloth | Only for `styles/materials.css` |
| `--theme-dark` | `0` | `1` | A number for `calc()`, so the theme icon needs no script |

`data-theme="dark"` works on any element: a cloth panel on a light page carries the whole dark set.

## Other tokens

| Group | Tokens |
|---|---|
| Fonts | `--font-display` (a Clarendon or slab), `--font-text`; `--weight-text` 420, `--weight-strong` 650, `--weight-display` 800 |
| Type size | `--text-xs` 13px, `-s` 15px, `-m` 17px, `-l` 20px, `-xl` 22 to 28px, `-2xl` 28 to 42px, `-3xl` 38 to 72px, `-giant` 128 to 480px |
| Line and tracking | `--leading-tight` 1.02, `-snug` 1.25, `-body` 1.6; `--tracking-tight`, `--tracking-label` |
| Space | `--space-1..12`: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96px; `--space-section`, `--space-gutter` |
| Corners | `--radius-s` 6px, `-m` 12px, `-l` 20px, `-pill` |
| Size | `--tap` 44px on touch, 40px with a mouse; `--header-h`, `--measure` 68ch |
| Stacking | `--z-bar` 40, `--z-toast` 60, `--z-skip` 80. Dialogs and menus use the browser's top layer |
| Easing | `--ease-out`, `-in-out`, `-drawer`, `-pop`, `-pop-soft`, `-settle`, `-gentle` |
| Time | `--dur-press` 120ms, `--dur-fast` 150ms, `--dur` 220ms, `--dur-slow` 400ms; `--press-scale` 0.97, or 1 with reduced motion |

## In Tailwind

`app/globals.css` maps the tokens and removes Tailwind's own colours, text sizes, corners, shadows and easings,
so a class that is not a token does not exist.

| Kind | Classes |
|---|---|
| Surface | `bg-bg`, `bg-elevated`, `bg-sunken`, `bg-solid`, `bg-accent` |
| Text | `text-ink`, `text-soft`, `text-muted`, `text-solid-ink`, `text-accent-ink` |
| Border | `border-line`, `border-line-strong`, `border-line-control` |
| Type | `font-display`, `font-text`, `text-xs` to `text-3xl`, `text-giant` |
| Shape | `rounded-s`, `-m`, `-l`, `-pill`; `shadow-s`, `-m`, `-l`; `ease-out` and the other easings |

## Measured contrast

WCAG 2.2 AA: 4.5:1 for text, 3:1 for shapes that carry meaning. Text on glass is measured over the darkest and the
lightest colour that can pass behind it, and over the accent. The table uses the flat colours. Measured from
screenshots, the textures cost up to 0.9 in light and 2.6 in dark: `--ink-muted`, the faintest text, stays at 5.1 or more over
98% of the pixels of the page and card surfaces in both themes. APCA is a second opinion and does not decide.

<!-- contrast:start -->

- Pairs checked: 76. Failures: 0.
- Lowest text pair: 4.95 (light, `--ink-muted` on `--glass-bg over darkest`).
- Lowest non-text pair: 3.52 (light, `--line-control` on `--bg-sunken`).
- Accent and plum are 125 degrees apart.

| Theme | Use | Front | Behind | Ratio | Needs | APCA Lc | Result |
|---|---|---|---|---|---|---|---|
| light | text | `--ink` | `--bg` | 13.48 | 4.5 | 88 | pass |
| light | text | `--ink` | `--bg-elevated` | 16.32 | 4.5 | 100 | pass |
| light | text | `--ink` | `--bg-sunken` | 11.77 | 4.5 | 80 | pass |
| light | text | `--ink-soft` | `--bg` | 8.32 | 4.5 | 78 | pass |
| light | text | `--ink-soft` | `--bg-elevated` | 10.08 | 4.5 | 91 | pass |
| light | text | `--ink-soft` | `--bg-sunken` | 7.27 | 4.5 | 70 | pass |
| light | text | `--ink-muted` | `--bg` | 6.09 | 4.5 | 71 | pass |
| light | text | `--ink-muted` | `--bg-elevated` | 7.38 | 4.5 | 83 | pass |
| light | text | `--ink-muted` | `--bg-sunken` | 5.32 | 4.5 | 63 | pass |
| light | text on a hovered surface | `--ink` | `--bg-hover` | 17.22 | 4.5 | 104 | pass |
| light | text on a hovered surface | `--ink-soft` | `--bg-hover` | 10.63 | 4.5 | 95 | pass |
| light | text on a hovered surface | `--ink-muted` | `--bg-hover` | 7.78 | 4.5 | 87 | pass |
| light | button label | `--solid-ink` | `--solid` | 16.32 | 4.5 | 102 | pass |
| light | button label, hover | `--solid-ink` | `--solid-hover` | 18.30 | 4.5 | 103 | pass |
| light | accent label | `--accent-ink` | `--accent` | 14.07 | 4.5 | 91 | pass |
| light | accent label, hover | `--accent-ink` | `--accent-hover` | 15.34 | 4.5 | 96 | pass |
| light | text on glass | `--ink` | `--glass-bg over darkest` | 10.94 | 4.5 | 75 | pass |
| light | text on glass | `--ink-soft` | `--glass-bg over darkest` | 6.76 | 4.5 | 66 | pass |
| light | text on glass | `--ink-muted` | `--glass-bg over darkest` | 4.94 | 4.5 | 59 | pass |
| light | focus ring on glass | `--focus` | `--glass-bg over darkest` | 10.94 | 3 | 75 | pass |
| light | text on glass | `--ink` | `--glass-bg over lightest` | 16.48 | 4.5 | 101 | pass |
| light | text on glass | `--ink-soft` | `--glass-bg over lightest` | 10.18 | 4.5 | 91 | pass |
| light | text on glass | `--ink-muted` | `--glass-bg over lightest` | 7.45 | 4.5 | 84 | pass |
| light | focus ring on glass | `--focus` | `--glass-bg over lightest` | 16.48 | 3 | 101 | pass |
| light | text on glass | `--ink` | `--glass-bg over accent` | 15.77 | 4.5 | 98 | pass |
| light | text on glass | `--ink-soft` | `--glass-bg over accent` | 9.74 | 4.5 | 89 | pass |
| light | text on glass | `--ink-muted` | `--glass-bg over accent` | 7.13 | 4.5 | 81 | pass |
| light | focus ring on glass | `--focus` | `--glass-bg over accent` | 15.77 | 3 | 98 | pass |
| light | focus ring | `--focus` | `--bg` | 13.48 | 3 | 88 | pass |
| light | control border | `--line-control` | `--bg` | 3.67 | 3 | 56 | pass |
| light | solid shape | `--solid` | `--bg` | 13.48 | 3 | 88 | pass |
| light | focus ring | `--focus` | `--bg-elevated` | 16.32 | 3 | 100 | pass |
| light | control border | `--line-control` | `--bg-elevated` | 3.89 | 3 | 64 | pass |
| light | solid shape | `--solid` | `--bg-elevated` | 16.32 | 3 | 100 | pass |
| light | focus ring | `--focus` | `--bg-sunken` | 11.77 | 3 | 80 | pass |
| light | control border | `--line-control` | `--bg-sunken` | 3.52 | 3 | 51 | pass |
| light | solid shape | `--solid` | `--bg-sunken` | 11.77 | 3 | 80 | pass |
| light | mark on accent | `--accent-ink` | `--accent` | 14.07 | 3 | 91 | pass |
| dark | text | `--ink` | `--bg` | 16.65 | 4.5 | 101 | pass |
| dark | text | `--ink` | `--bg-elevated` | 13.95 | 4.5 | 99 | pass |
| dark | text | `--ink` | `--bg-sunken` | 17.97 | 4.5 | 101 | pass |
| dark | text | `--ink-soft` | `--bg` | 12.02 | 4.5 | 79 | pass |
| dark | text | `--ink-soft` | `--bg-elevated` | 10.07 | 4.5 | 77 | pass |
| dark | text | `--ink-soft` | `--bg-sunken` | 12.98 | 4.5 | 79 | pass |
| dark | text | `--ink-muted` | `--bg` | 9.13 | 4.5 | 63 | pass |
| dark | text | `--ink-muted` | `--bg-elevated` | 7.65 | 4.5 | 61 | pass |
| dark | text | `--ink-muted` | `--bg-sunken` | 9.86 | 4.5 | 64 | pass |
| dark | text on a hovered surface | `--ink` | `--bg-hover` | 17.20 | 4.5 | 101 | pass |
| dark | text on a hovered surface | `--ink-soft` | `--bg-hover` | 12.42 | 4.5 | 79 | pass |
| dark | text on a hovered surface | `--ink-muted` | `--bg-hover` | 9.43 | 4.5 | 64 | pass |
| dark | button label | `--solid-ink` | `--solid` | 15.91 | 4.5 | 98 | pass |
| dark | button label, hover | `--solid-ink` | `--solid-hover` | 17.22 | 4.5 | 104 | pass |
| dark | accent label | `--accent-ink` | `--accent` | 14.07 | 4.5 | 91 | pass |
| dark | accent label, hover | `--accent-ink` | `--accent-hover` | 15.34 | 4.5 | 96 | pass |
| dark | text on glass | `--ink` | `--glass-bg over darkest` | 16.15 | 4.5 | 100 | pass |
| dark | text on glass | `--ink-soft` | `--glass-bg over darkest` | 11.66 | 4.5 | 78 | pass |
| dark | text on glass | `--ink-muted` | `--glass-bg over darkest` | 8.86 | 4.5 | 63 | pass |
| dark | focus ring on glass | `--focus` | `--glass-bg over darkest` | 16.15 | 3 | 100 | pass |
| dark | text on glass | `--ink` | `--glass-bg over lightest` | 9.74 | 4.5 | 92 | pass |
| dark | text on glass | `--ink-soft` | `--glass-bg over lightest` | 7.03 | 4.5 | 70 | pass |
| dark | text on glass | `--ink-muted` | `--glass-bg over lightest` | 5.34 | 4.5 | 55 | pass |
| dark | focus ring on glass | `--focus` | `--glass-bg over lightest` | 9.74 | 3 | 92 | pass |
| dark | text on glass | `--ink` | `--glass-bg over accent` | 10.53 | 4.5 | 94 | pass |
| dark | text on glass | `--ink-soft` | `--glass-bg over accent` | 7.60 | 4.5 | 72 | pass |
| dark | text on glass | `--ink-muted` | `--glass-bg over accent` | 5.77 | 4.5 | 56 | pass |
| dark | focus ring on glass | `--focus` | `--glass-bg over accent` | 10.53 | 3 | 94 | pass |
| dark | focus ring | `--focus` | `--bg` | 16.65 | 3 | 101 | pass |
| dark | control border | `--line-control` | `--bg` | 5.66 | 3 | 42 | pass |
| dark | solid shape | `--solid` | `--bg` | 16.65 | 3 | 101 | pass |
| dark | focus ring | `--focus` | `--bg-elevated` | 13.95 | 3 | 99 | pass |
| dark | control border | `--line-control` | `--bg-elevated` | 5.18 | 3 | 43 | pass |
| dark | solid shape | `--solid` | `--bg-elevated` | 13.95 | 3 | 99 | pass |
| dark | focus ring | `--focus` | `--bg-sunken` | 17.97 | 3 | 101 | pass |
| dark | control border | `--line-control` | `--bg-sunken` | 5.81 | 3 | 40 | pass |
| dark | solid shape | `--solid` | `--bg-sunken` | 17.97 | 3 | 101 | pass |
| dark | mark on accent | `--accent-ink` | `--accent` | 14.07 | 3 | 91 | pass |

<!-- contrast:end -->
