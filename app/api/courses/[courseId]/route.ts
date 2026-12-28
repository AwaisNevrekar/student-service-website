import { deleteCourse, getCourse, updateCourse } from "@/lib/data/courses";
import { ApiError } from "@/lib/http/errors";
import { idParam, route } from "@/lib/http/route";
import { coursePatch } from "@/lib/schemas/courses";

const params = idParam("courseId");

export const GET = route({ auth: "verified", limit: "api", params }, async ({ userId, params }) => {
  const course = await getCourse(userId, params.courseId);
  if (!course) throw new ApiError("not_found");
  return course;
});

export const PATCH = route({ auth: "verified", limit: "api", params, body: coursePatch }, ({ userId, params, body }) =>
  updateCourse(userId, params.courseId, body),
);

export const DELETE = route({ auth: "verified", limit: "api", params }, async ({ userId, params }) => {
  await deleteCourse(userId, params.courseId);
  return { ok: true };
});
