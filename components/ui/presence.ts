/**
 * Opening and closing for anything in the top layer. CSS transitions on `data-state` do the
 * moving, so a change of mind half way continues from where the element is.
 *
 *   closed   not shown, holds the starting pose
 *   open     the resting pose
 *   closing  the starting pose again; when the transitions end the element is really hidden
 */
export function setPresence(el: HTMLElement, open: boolean, show: () => void, hide: () => void) {
  if (open) {
    if (el.dataset.state === "open") return;
    if (el.dataset.state !== "closing") {
      el.dataset.state = "closed";
      show();
      el.getBoundingClientRect(); // fixes the starting pose, so the transition has somewhere to start
    }
    el.dataset.state = "open";
    return;
  }
  if (el.dataset.state !== "open") return;
  el.dataset.state = "closing";
  const moving = el.getAnimations().filter((a) => a instanceof CSSTransition);
  void Promise.allSettled(moving.map((a) => a.finished)).then(() => {
    if (el.dataset.state !== "closing") return; // reopened in the meantime
    el.dataset.state = "closed";
    hide();
  });
}

/** Places a fixed element beside its anchor, inside the window, growing from the anchor's side. */
export function placeBeside(
  el: HTMLElement,
  anchor: Element,
  { side = "bottom", align = "center", gap = 8 }: { side?: "top" | "bottom"; align?: "start" | "center" | "end"; gap?: number },
) {
  const at = anchor.getBoundingClientRect();
  const width = el.offsetWidth;
  const height = el.offsetHeight;
  const edge = 8;
  const viewWidth = document.documentElement.clientWidth;
  const viewHeight = window.innerHeight;
  const fitsBelow = at.bottom + gap + height <= viewHeight - edge;
  const fitsAbove = at.top - gap - height >= edge;
  const below = side === "bottom" ? fitsBelow || !fitsAbove : !fitsAbove && fitsBelow;
  const wanted = align === "start" ? at.left : align === "end" ? at.right - width : at.left + at.width / 2 - width / 2;
  const left = Math.max(edge, Math.min(wanted, viewWidth - width - edge));
  const top = Math.max(edge, below ? at.bottom + gap : at.top - gap - height);
  el.style.setProperty("left", `${Math.round(left)}px`);
  el.style.setProperty("top", `${Math.round(top)}px`);
  el.style.setProperty("transform-origin", `${Math.round(at.left + at.width / 2 - left)}px ${below ? "0%" : "100%"}`);
}
