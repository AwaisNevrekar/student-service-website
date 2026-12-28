import { createCourse, listCourses } from "@/lib/data/courses";
import { route } from "@/lib/http/route";
import { courseInput, courseListQuery } from "@/lib/schemas/courses";

export const GET = route({ auth: "verified", limit: "api", query: courseListQuery }, ({ userId, query }) =>
  listCourses(userId, { archived: query.archived === "1" }),
);

export const POST = route({ auth: "verified", limit: "api", body: courseInput }, ({ userId, body }) =>
  createCourse(userId, body),
);
