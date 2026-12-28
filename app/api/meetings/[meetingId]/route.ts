import { deleteMeeting, updateMeeting } from "@/lib/data/meetings";
import { idParam, route } from "@/lib/http/route";
import { meetingPatch } from "@/lib/schemas/courses";

const params = idParam("meetingId");

export const PATCH = route({ auth: "verified", limit: "api", params, body: meetingPatch }, ({ userId, params, body }) =>
  updateMeeting(userId, params.meetingId, body),
);

export const DELETE = route({ auth: "verified", limit: "api", params }, async ({ userId, params }) => {
  await deleteMeeting(userId, params.meetingId);
  return { ok: true };
});
