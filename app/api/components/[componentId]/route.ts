import { deleteComponent, updateComponent } from "@/lib/data/grades";
import { idParam, route } from "@/lib/http/route";
import { componentPatch } from "@/lib/schemas/grades";

const params = idParam("componentId");

export const PATCH = route(
  { auth: "verified", limit: "api", params, body: componentPatch },
  ({ userId, params, body }) => updateComponent(userId, params.componentId, body),
);

export const DELETE = route({ auth: "verified", limit: "api", params }, async ({ userId, params }) => {
  await deleteComponent(userId, params.componentId);
  return { ok: true };
});
