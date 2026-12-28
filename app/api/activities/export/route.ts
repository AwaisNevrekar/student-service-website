import { activitiesToExport } from "@/lib/data/activities";
import { activitiesToDocx, DOCX_TYPE } from "@/lib/export/docx";
import { ApiError } from "@/lib/http/errors";
import { fileReply, route } from "@/lib/http/route";
import { activitiesToText } from "@/lib/logic/activityText";
import { activityExport } from "@/lib/schemas/activities";

export const POST = route(
  { auth: "verified", limit: "export_search", body: activityExport },
  async ({ userId, body }) => {
    const chosen = await activitiesToExport(userId, body.ids);
    if (!chosen) throw new ApiError("not_found");
    if (body.format === "text") return { text: activitiesToText(chosen) };
    return fileReply(await activitiesToDocx(chosen), { filename: "activities.docx", contentType: DOCX_TYPE });
  },
);
