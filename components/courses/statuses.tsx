import { CircleCheck, CircleDashed, CircleX, OctagonAlert, ShieldCheck, TriangleAlert, type LucideIcon } from "lucide-react";
import { StatusTag, type StatusTone } from "@/components/ui/Status";
import type { AttendanceStatus } from "@/lib/logic/attendance";
import { ATTENDANCE_WORDS } from "@/lib/schemas/attendance";

/** Icon and tone of each attendance status, docs/ux/COPY.md 7.2. */
const LOOKS: Record<AttendanceStatus, [LucideIcon, StatusTone]> = {
  no_plan: [CircleDashed, "quiet"],
  safe: [ShieldCheck, "normal"],
  close: [TriangleAlert, "strong"],
  at_limit: [OctagonAlert, "strong"],
  below: [CircleX, "strong"],
  done: [CircleCheck, "normal"],
};

export function AttendanceTag({ status }: { status: AttendanceStatus }) {
  const [Icon, tone] = LOOKS[status];
  return (
    <StatusTag tone={tone} icon={<Icon />}>
      {ATTENDANCE_WORDS[status]}
    </StatusTag>
  );
}
