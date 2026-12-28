import { createEvent, listCalendar } from "@/lib/data/events";
import { route } from "@/lib/http/route";
import { calendarRange, newEvent } from "@/lib/schemas/events";

export const GET = route({ auth: "verified", limit: "api", query: calendarRange }, ({ userId, query }) =>
  listCalendar(userId, query),
);

export const POST = route({ auth: "verified", limit: "api", body: newEvent }, ({ userId, body }) =>
  createEvent(userId, body),
);
