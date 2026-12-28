import { deleteEvent, getEvent, updateEvent } from "@/lib/data/events";
import { ApiError } from "@/lib/http/errors";
import { idParam, route } from "@/lib/http/route";
import { eventPatch } from "@/lib/schemas/events";

const params = idParam("eventId");

export const GET = route({ auth: "verified", limit: "api", params }, async ({ userId, params }) => {
  const event = await getEvent(userId, params.eventId);
  if (!event) throw new ApiError("not_found");
  return event;
});

export const PATCH = route(
  { auth: "verified", limit: "api", params, body: eventPatch },
  async ({ userId, params, body }) => {
    const event = await updateEvent(userId, params.eventId, body);
    if (!event) throw new ApiError("not_found");
    return event;
  },
);

export const DELETE = route({ auth: "verified", limit: "api", params }, async ({ userId, params }) => {
  if (!(await deleteEvent(userId, params.eventId))) throw new ApiError("not_found");
  return { ok: true };
});
