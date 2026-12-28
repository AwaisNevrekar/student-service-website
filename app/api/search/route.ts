import { search } from "@/lib/data/search";
import { route } from "@/lib/http/route";
import { searchQuery } from "@/lib/schemas/search";

export const GET = route({ auth: "verified", limit: "search", query: searchQuery }, ({ userId, query }) =>
  search(userId, query.q),
);
