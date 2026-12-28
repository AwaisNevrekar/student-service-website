import { exportCalendar } from "@/lib/data/calendar-export";
import { fileReply, route } from "@/lib/http/route";

export const GET = route({ auth: "verified", limit: "export_search" }, async ({ userId }) => {
  const { filename, content } = await exportCalendar(userId);
  return fileReply(content, { filename, contentType: "text/calendar; charset=utf-8" });
});
