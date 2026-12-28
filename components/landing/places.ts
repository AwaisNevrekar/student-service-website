/** The three places on the landing page that its menus name. */
export const PLACES = [
  { id: "features", label: "Features" },
  { id: "how", label: "How it works" },
  { id: "questions", label: "Questions" },
] as const;

export type PlaceId = (typeof PLACES)[number]["id"];
