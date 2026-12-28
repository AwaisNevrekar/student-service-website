import { createComponent } from "@/lib/data/grades";
import { idParam, route } from "@/lib/http/route";
import { componentInput } from "@/lib/schemas/grades";

export const POST = route(
  { auth: "verified", limit: "api", params: idParam("courseId"), body: componentInput },
  ({ userId, params, body }) => createComponent(userId, params.courseId, body),
);
