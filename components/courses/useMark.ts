"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { toast } from "@/components/ui/Toast";
import { api } from "@/lib/client/api";
import { forgetCourses } from "@/lib/client/courses";
import type { AttendanceRecord, AttendanceResult } from "@/lib/data/attendance";
import { attendanceSentence } from "@/lib/schemas/attendance";

/** What has to be sent to have a removed mark back. */
const again = ({ heldOn, status, meetingId, note }: AttendanceRecord) => ({ heldOn, status, note, ...(meetingId && { meetingId }) });

/** Removing a mark, and the toasts with `Undo` of docs/ux/COPY.md 5.1. */
export function useMark(courseId: string) {
  const router = useRouter();

  /** Runs what takes a change back, and reads the page again. */
  const undo = useCallback(
    async (request: () => ReturnType<typeof api>) => {
      const answer = await request();
      if (!answer.ok) toast({ title: answer.error.message, tone: "problem" });
      forgetCourses();
      router.refresh();
    },
    [router],
  );

  const remove = useCallback(
    async (record: AttendanceRecord): Promise<boolean> => {
      const answer = await api<AttendanceResult>("DELETE", `/api/attendance/${record.id}`);
      if (!answer.ok && answer.error.code !== "not_found") {
        toast({ title: answer.error.message, tone: "problem" });
        return false;
      }
      forgetCourses();
      router.refresh();
      toast({
        title: "Mark removed.",
        action: { label: "Undo", onClick: () => void undo(() => api("POST", `/api/courses/${courseId}/attendance`, again(record))) },
      });
      return true;
    },
    [courseId, router, undo],
  );

  /** `before` is the record as it was, when there was one: then `Undo` brings that back instead of removing it. */
  const announce = useCallback(
    ({ record, summary }: AttendanceResult, before: AttendanceRecord | undefined) => {
      const { heldOn, status, note } = before ?? record;
      toast({
        title: record.status === "attended" ? "Marked as attended." : "Marked as missed.",
        description: attendanceSentence(summary),
        action: {
          label: "Undo",
          onClick: () =>
            void undo(() =>
              before
                ? api("PATCH", `/api/attendance/${record.id}`, { heldOn, status, note })
                : api("DELETE", `/api/attendance/${record.id}`),
            ),
        },
      });
    },
    [undo],
  );

  return { remove, announce };
}
