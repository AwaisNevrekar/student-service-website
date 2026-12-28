import { listNotifications } from "@/lib/data/notifications";
import { route } from "@/lib/http/route";

export const GET = route({ auth: "verified", limit: "api" }, ({ userId }) => listNotifications(userId));
