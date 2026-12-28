import { deleteAttendance, updateAttendance } from "@/lib/data/attendance";
import { idParam, route } from "@/lib/http/route";
import { attendancePatch } from "@/lib/schemas/attendance";

const params = idParam("recordId");

export const PATCH = route(
  { auth: "verified", limit: "api", params, body: attendancePatch },
  ({ userId, params, body }) => updateAttendance(userId, params.recordId, body),
);

export const DELETE = route({ auth: "verified", limit: "api", params }, ({ userId, params }) =>
  deleteAttendance(userId, params.recordId),
);
