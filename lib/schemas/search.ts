import { z } from "./zod";

/** GET /api/search */
export const searchQuery = z.strictObject({
  q: z
    .string("Type what you are looking for.")
    .trim()
    .min(1, "Type what you are looking for.")
    .max(80, "Use 80 characters or fewer."),
});
