import { markRead } from "@/lib/data/notifications";
import { route } from "@/lib/http/route";
import { readNotifications } from "@/lib/schemas/events";

export const POST = route({ auth: "verified", limit: "api", body: readNotifications }, ({ userId, body }) =>
  markRead(userId, body),
);
