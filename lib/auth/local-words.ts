import "server-only";
import { BRAND } from "@/lib/brand";

/**
 * What someone here tries first, and the bundled lists of common passwords do not know (CONTRACT 5). A new
 * word needs 4 letters or more, or it takes pieces out of ordinary words. A space also stands for a hyphen, a
 * dot, any other sign, or nothing.
 */
const PLACES = [
  "abu dhabi", "ajman", "al ain", "al dhafra", "burj khalifa", "deira", "dubai", "emirates", "fujairah", "jumeirah",
  "khor fakkan", "ras al khaimah", "sharjah", "uae", "umm al quwain", "united arab emirates", "yas island",
];
const UNIVERSITIES = [
  "american university", "birmingham", "canadian university", "heriot watt", "higher colleges", "khalifa university",
  "manipal", "middlesex", "murdoch", "new york university", "sorbonne", "university", "university of", "wollongong",
  "zayed university",
];
const FIRST_NAMES = [
  "abdulla", "abdullah", "abdulrahman", "ahmad", "ahmed", "aisha", "amna", "ayesha", "faisal", "fatima", "fatma",
  "hamad", "hamdan", "hassan", "hussain", "hussein", "ibrahim", "khaled", "khalid", "khalifa", "latifa", "layla",
  "mansoor", "mariam", "maryam", "mohamed", "mohammad", "mohammed", "muhammad", "noor", "noora", "omar", "priya",
  "rahul", "rashed", "rashid", "saeed", "salem", "sara", "sarah", "shamma", "sultan", "yousef", "youssef", "zaid",
  "zainab", "zayed",
];

/** Longest first, so that "American University of" goes before "university". */
const LOCAL_WORDS = new RegExp(
  [...PLACES, ...UNIVERSITIES, ...FIRST_NAMES, BRAND.toLowerCase()]
    .toSorted((a, b) => b.length - a.length)
    .map((name) => name.replaceAll(" ", String.raw`[^\p{L}\p{N}]*`))
    .join("|"),
  "gu",
);

/** The password without these words. It must be in lower case. */
export const withoutLocalWords = (password: string): string => password.replace(LOCAL_WORDS, "");
