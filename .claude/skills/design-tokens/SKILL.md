---
name: design-tokens
description: Use when creating, changing or reviewing design tokens (colour, type, spacing, radii, shadows, motion), when adding light or dark mode values, when checking WCAG AA contrast, and when adding or changing any animation or reduced-motion behaviour.
---

# Design tokens

Sources: `MASTER_PROMPT.md` Part 1 UI and Motion, Part 2 B. The token list in
`docs/CONTRACT.md` is the truth. Never use a value that is not a token. To add or change one, ask
the master to update the contract first.

## Structure

| Group | Holds |
|---|---|
| Colour | Surfaces, text, borders, accent, status colours. Every token has a light and a dark value |
| Type | Font families, size scale, line heights, weights, letter spacing |
| Space | One spacing scale |
| Radius | As few values as possible |
| Shadow | Named levels |
| Motion | Durations and easings |

- Semantic names (what it is for), not raw colour names.
- Default theme follows the system setting. A manual toggle overrides it and is persisted.
- The feel is light, airy, simple and calm in both modes. Not dark-only. Avoid generic template looks.
- Old-project tokens in `docs/CONTRACT_DRAFT.md` are background only.

## Contrast (measure, do not estimate)

| Pair | Minimum |
|---|---|
| Body text on its background | 4.5:1 |
| Large text (24px, or 19px bold) on its background | 3:1 |
| Input borders, focus rings, icons that carry meaning | 3:1 |

- Check every text and background pair in light and in dark mode.
- Record the measured ratios in a table next to the tokens in `docs/CONTRACT.md`.
- Status is never shown by colour alone: add an icon or words.
- Focus states are always visible.

## Motion rules

- Animate `transform` and `opacity` only. No layout properties.
- No layout shift from any animation.
- Cursor effects (parallax, tilt) are off on touch devices.
- Scroll motion uses IntersectionObserver or ScrollTrigger.
- Lazy-load below the fold.

## Reduced motion

With `prefers-reduced-motion: reduce`:
- Parallax and tilt are disabled.
- Animations are replaced by simple fades.
- The fluid layer does not mount (see the `fluid-gate` skill).

Test it: emulate reduced motion and confirm each rule.

## Checks before handing off

| Check | Done |
|---|---|
| No hard-coded colour, size or duration outside the token file | |
| Every pair measured in both modes | |
| Toggle persists and system default works | |
| Works from 360px width | |
| Reduced motion verified | |
| Contract updated by the master | |
