import { deleteActivity, getActivity, updateActivity } from "@/lib/data/activities";
import { ApiError } from "@/lib/http/errors";
import { idParam, route } from "@/lib/http/route";
import { activityPatch } from "@/lib/schemas/activities";

const params = idParam("activityId");

export const GET = route({ auth: "verified", limit: "api", params }, async ({ userId, params }) => {
  const activity = await getActivity(userId, params.activityId);
  if (!activity) throw new ApiError("not_found");
  return activity;
});

export const PATCH = route(
  { auth: "verified", limit: "api", params, body: activityPatch },
  async ({ userId, params, body }) => {
    const activity = await updateActivity(userId, params.activityId, body);
    if (!activity) throw new ApiError("not_found");
    return activity;
  },
);

export const DELETE = route({ auth: "verified", limit: "api", params }, async ({ userId, params }) => {
  if (!(await deleteActivity(userId, params.activityId))) throw new ApiError("not_found");
  return { ok: true };
});
