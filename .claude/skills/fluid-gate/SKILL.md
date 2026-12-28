---
name: fluid-gate
description: Use when building, changing, placing or testing the fluid (WebGL) layer, its fallback component or its feature flag, and when checking that it stays within the performance and security gates in MASTER_PROMPT.md Part 2 section A.
---

# Fluid gate

Source: `MASTER_PROMPT.md` Part 2 A. Fluid is an added layer. Cursor parallax, tilt and scroll
reveals stay.

## Placement

- Use it only where it earns its cost. Never on a frequently used screen.
- Record every placement, and every place it is deliberately absent, in `docs/DECISIONS.md`.

## Behaviour

- Driven by scroll velocity and direction, with light pointer reaction on desktop.
- Fully idle (no animation frames requested) when nothing moves, when off screen, and when the tab is hidden.

## Performance gates (all required)

| Gate | Rule |
|---|---|
| Resolution | Low simulation and dye resolution; devicePixelRatio capped at 1.5 |
| Adaptive quality | Average frame time over 22 ms: halve resolutions. Still failing: disable and show the fallback |
| Loading | Lazy, after first paint and after the page is interactive. Must not block LCP or cause layout shift |
| Lighthouse | Mobile performance 90 or above with fluid on. Report mobile and desktop numbers |

## Must not mount (use the CSS gradient fallback)

- Touch devices
- `prefers-reduced-motion: reduce`
- No WebGL support
- Low-memory or low-core devices
- Feature flag off
- Any screen the placement decision excludes

## Look

- Colours come from the design tokens in `docs/CONTRACT.md`.
- Works in light and dark mode with blending suited to each. Light mode stays light and airy.
- Opacity capped so text passes WCAG AA against the brightest dye colour. Measure it.

## Security

- No third-party network calls. Shaders bundled locally.
- No loosening of the CSP. If a directive seems needed, tell the owner which and why before adding it.
- No new dependency without its size and licence named and the dependency audit run.

## Required deliverables

1. A feature flag that turns it off in production without a code change.
2. A fallback component (CSS gradient).
3. A test or check that it does not mount in each "must not mount" case above.
4. Measured frame time and Lighthouse numbers in `docs/qa/`. Never report an unmeasured number.

## Check before handing off

| Check | Done |
|---|---|
| Idle when still, off screen and tab hidden | |
| All mount exclusions tested | |
| Adaptive downgrade and disable path exercised | |
| No layout shift, LCP unaffected | |
| AA contrast over the brightest dye in both modes | |
| CSP unchanged | |
| Flag off shows the fallback | |
