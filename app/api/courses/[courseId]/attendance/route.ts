import { listAttendance, saveAttendance } from "@/lib/data/attendance";
import { ApiError } from "@/lib/http/errors";
import { idParam, route } from "@/lib/http/route";
import { attendanceInput } from "@/lib/schemas/attendance";

const params = idParam("courseId");

export const GET = route({ auth: "verified", limit: "api", params }, async ({ userId, params }) => {
  const records = await listAttendance(userId, params.courseId);
  if (!records) throw new ApiError("not_found");
  return records;
});

export const POST = route(
  { auth: "verified", limit: "api", params, body: attendanceInput },
  ({ userId, params, body }) => saveAttendance(userId, params.courseId, body),
);
