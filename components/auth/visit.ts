/** Browser only. What the account pages hand to each other, and how they leave. */

const KEY = "signup-email";

/** Kept in this tab only, so `/check-email` can name the address without it ever being in a URL. */
export function keepEmail(email: string): void {
  try {
    sessionStorage.setItem(KEY, email);
  } catch {
    // Storage is blocked. The next page then shows its general words.
  }
}

export function keptEmail(): string {
  try {
    return sessionStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

let justSignedUp = false;
/** The stamp strikes once on the page after sign up. The same for everyone, so it says nothing about the account. */
export function announceSignup(): void {
  justSignedUp = true;
}
export function takeSignup(): boolean {
  const was = justSignedUp;
  justSignedUp = false;
  return was;
}

function forgetEmail(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was kept.
  }
}

/** Where an answer may send the student. Anything else would be an open redirect. */
const PLACES = ["/", "/login", "/check-email", "/welcome", "/dashboard"] as const;
export type Place = (typeof PLACES)[number];

/** Never settles, so a button keeps working until the next page is there and cannot be pressed twice. */
export const leaving = (): Promise<never> => new Promise(() => {});

/** A full page load on purpose: nothing of the student before may stay in memory. */
export function leaveTo(place: Place): Promise<never> {
  forgetEmail();
  location.assign(PLACES.find((known) => known === place) ?? "/dashboard");
  return leaving();
}

/** After a wrong password: the rest stays, and the student can type again at once. */
export function emptyPassword(form: HTMLFormElement): void {
  const input = form.querySelector<HTMLInputElement>("input[name=password]");
  if (!input) return;
  input.value = "";
  input.focus();
}
