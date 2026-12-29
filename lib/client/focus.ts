/**
 * Puts the keyboard on the page's heading, without scrolling. For when the control that has it is about to go away, such
 * as the row of an item that was deleted: otherwise a keyboard or screen reader starts again at the top of the page.
 */
export function focusHeading(): void {
  // One frame later, because a closing dialog first gives the focus back to the button that opened it.
  requestAnimationFrame(() => document.querySelector<HTMLElement>("#main h1")?.focus({ preventScroll: true }));
}
