/** How long a panel may take to close: going back in the history, and then its way out. */
const CLOSING_MS = 2000;

/**
 * Puts the keyboard on the page's heading, without scrolling. For when the control that has it is about to go away, such
 * as the row of an item that was deleted: otherwise a keyboard or screen reader starts again at the top of the page.
 */
export function focusHeading(): void {
  const start = performance.now();
  const look = () => {
    // Behind an open dialog nothing can take the focus, and a closing one first gives it back to the button that opened it.
    if (document.querySelector("dialog[open]")) {
      if (performance.now() - start < CLOSING_MS) requestAnimationFrame(look);
      return;
    }
    const heading = document.querySelector<HTMLElement>("#main h1");
    if (!heading) return;
    if (!heading.hasAttribute("tabindex")) heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  };
  requestAnimationFrame(look);
}

/** The same inside a panel that stays open: the focus goes to its title. `inside` is anything in that panel. */
export function focusPanelTitle(inside: Element): void {
  inside.closest("dialog")?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
}
