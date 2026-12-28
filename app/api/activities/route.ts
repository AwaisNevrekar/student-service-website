import { createActivity, listActivities } from "@/lib/data/activities";
import { route } from "@/lib/http/route";
import { newActivity } from "@/lib/schemas/activities";

export const GET = route({ auth: "verified", limit: "api" }, ({ userId }) => listActivities(userId));

export const POST = route({ auth: "verified", limit: "api", body: newActivity }, ({ userId, body }) =>
  createActivity(userId, body),
);
