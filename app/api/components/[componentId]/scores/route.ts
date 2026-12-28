import { createScore } from "@/lib/data/grades";
import { idParam, route } from "@/lib/http/route";
import { scoreInput } from "@/lib/schemas/grades";

export const POST = route(
  { auth: "verified", limit: "api", params: idParam("componentId"), body: scoreInput },
  ({ userId, params, body }) => createScore(userId, params.componentId, body),
);
