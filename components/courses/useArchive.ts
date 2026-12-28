"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { toast } from "@/components/ui/Toast";
import { api } from "@/lib/client/api";
import { forgetCourses } from "@/lib/client/courses";

/** Puts a course away or brings it back, and says so. Archiving can be undone. Answers whether it worked. */
export function useArchive(course: { id: string; name: string }): (archived: boolean) => Promise<boolean> {
  const router = useRouter();
  const { id, name } = course;
  return useCallback(
    async function set(archived: boolean): Promise<boolean> {
      const answer = await api("PATCH", `/api/courses/${id}`, { archived });
      if (!answer.ok) {
        toast({ title: answer.error.message, tone: "problem" });
        return false;
      }
      forgetCourses();
      router.refresh();
      if (archived) toast({ title: `${name} is archived.`, action: { label: "Undo", onClick: () => void set(false) } });
      else toast({ title: `${name} is back in your courses.` });
      return true;
    },
    [id, name, router],
  );
}
