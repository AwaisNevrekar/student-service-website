/** How long a panel may take to close: going back in the history, and then its way out. */
const CLOSING_MS = 2000;

/**
 * Puts the keyboard on the page's heading, without scrolling. For when the control that has it is about to go away, such
 * as the row of an item that was deleted: otherwise a keyboard or screen reader starts again at the top of the page.
 */
export function focusHeading(): void {
  requestAnimationFrame(() =>
    onceNothingIsOpen(() => {
      const heading = document.querySelector<HTMLElement>("#main h1");
      if (!heading) return;
      if (!heading.hasAttribute("tabindex")) heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }),
  );
}

/**
 * The same with a control of your choice, such as the button of the next row. Call it before the row with the focus is
 * taken away, and with a control that stays: nobody has to guess when React has drawn the change.
 */
export function focusInstead(control: HTMLElement | null | undefined): void {
  onceNothingIsOpen(() => control?.focus({ preventScroll: true }));
}

/** At once if no dialog is open. Behind an open one nothing can take the focus, and a closing one first gives it back. */
function onceNothingIsOpen(put: () => void): void {
  const start = performance.now();
  const look = () => {
    if (!document.querySelector("dialog[open]")) put();
    else if (performance.now() - start < CLOSING_MS) requestAnimationFrame(look);
  };
  look();
}

/** The same inside a panel that stays open: the focus goes to its title. `inside` is anything in that panel. */
export function focusPanelTitle(inside: Element): void {
  inside.closest("dialog")?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
}
