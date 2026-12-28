/**
 * Browser only. Open panels live in the URL (docs/ux/NAVIGATION.md section 9), one at a time. These change it
 * without asking the server for the page again, and `useSearchParams()` sees the change at once.
 */

const PANEL_KEYS = ["add", "panel", "event", "class", "on", "edit", "id", "activity"] as const;

function withoutPanel(): URLSearchParams {
  const params = new URLSearchParams(location.search);
  for (const key of PANEL_KEYS) params.delete(key);
  return params;
}

const urlOf = (params: URLSearchParams): string => `${location.pathname}${params.size > 0 ? `?${params}` : ""}`;

const isOurs = (): boolean => (history.state as { panel?: boolean } | null)?.panel === true;

/** `openPanel({ event: id })`. A panel opened from another panel takes its place, so Back still closes in one step. */
export function openPanel(values: Partial<Record<(typeof PANEL_KEYS)[number], string>>): void {
  const params = withoutPanel();
  for (const [key, value] of Object.entries(values)) if (value) params.set(key, value);
  const change = isOurs() ? "replaceState" : "pushState";
  history[change]({ panel: true }, "", urlOf(params));
}

let leaving = false;

/** Goes back when the panel was opened here. A panel that came with a link is only taken out of the URL. */
export function closePanel(): void {
  if (!isOurs()) {
    history.replaceState(null, "", urlOf(withoutPanel()));
    return;
  }
  // Going back takes a moment. A second call in that time would leave the page.
  if (leaving) return;
  leaving = true;
  const arrived = () => {
    leaving = false;
    clearTimeout(late);
    removeEventListener("popstate", arrived);
  };
  const late = setTimeout(arrived, 1000);
  addEventListener("popstate", arrived);
  history.back();
}

/** For a filter that needs no answer from the server. It replaces the step, so Back leaves the page. */
export function setFilter(values: Record<string, string | null>): void {
  const params = new URLSearchParams(location.search);
  for (const [key, value] of Object.entries(values)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  history.replaceState(null, "", urlOf(params));
}
