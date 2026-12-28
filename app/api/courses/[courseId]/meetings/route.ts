import { createMeeting } from "@/lib/data/meetings";
import { idParam, route } from "@/lib/http/route";
import { meetingInput } from "@/lib/schemas/courses";

export const POST = route(
  { auth: "verified", limit: "api", params: idParam("courseId"), body: meetingInput },
  ({ userId, params, body }) => createMeeting(userId, params.courseId, body),
);
