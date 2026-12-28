import { deleteScore, updateScore } from "@/lib/data/grades";
import { idParam, route } from "@/lib/http/route";
import { scorePatch } from "@/lib/schemas/grades";

const params = idParam("scoreId");

export const PATCH = route({ auth: "verified", limit: "api", params, body: scorePatch }, ({ userId, params, body }) =>
  updateScore(userId, params.scoreId, body),
);

export const DELETE = route({ auth: "verified", limit: "api", params }, async ({ userId, params }) => {
  await deleteScore(userId, params.scoreId);
  return { ok: true };
});
