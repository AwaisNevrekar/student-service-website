import { openPanel } from "@/lib/client/panel";

/** The seven kinds of the Add panel, in the order they are offered (docs/ux/NAVIGATION.md section 4). */
export const ADD_KINDS = ["assignment", "exam", "score", "custom", "class", "course", "activity"] as const;
export type AddKind = (typeof ADD_KINDS)[number];

/** The word on the choice, and the row in search. */
export const ADD_WORDS: Record<AddKind, { name: string; action: string }> = {
  assignment: { name: "Assignment", action: "Add an assignment" },
  exam: { name: "Exam", action: "Add an exam" },
  score: { name: "Score", action: "Add a score" },
  custom: { name: "Event", action: "Add an event" },
  class: { name: "One-off class", action: "Add a one-off class" },
  course: { name: "Course", action: "Add a course" },
  activity: { name: "Activity", action: "Add an activity" },
};

export const isAddKind = (value: string | null): value is AddKind => ADD_KINDS.some((kind) => kind === value);

/** `/courses/<id>`: the id, or null on any other page. */
export const courseInPath = (pathname: string): string | null => /^\/courses\/([^/]+)$/.exec(pathname)?.[1] ?? null;

/**
 * Text for the first field, handed over in memory: nothing a student types goes into the address
 * (docs/ux/NAVIGATION.md section 9).
 */
let handedOver = "";
export const readHandedOver = (): string => handedOver;
export const forgetHandedOver = (): void => {
  handedOver = "";
};

/** Opens the Add panel on one kind, with a title filled in if there is one. */
export function openAddOf(kind: AddKind, title = ""): void {
  handedOver = title;
  openPanel({ add: kind });
}

/**
 * Opens the Add panel on the kind that fits the page. The grades tab opens Score only when the course has parts,
 * which that page says with `data-has-parts` on any element inside it.
 */
export function openAdd(): void {
  const { pathname, search } = location;
  const tab = new URLSearchParams(search).get("tab") ?? "grades";
  const hasParts = document.querySelector("#main [data-has-parts]") !== null;
  const kind: AddKind =
    pathname === "/courses"
      ? "course"
      : pathname === "/activities"
        ? "activity"
        : courseInPath(pathname) && tab === "grades" && hasParts
          ? "score"
          : "assignment";
  openAddOf(kind);
}
