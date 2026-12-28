"use client";

import { Archive, ArchiveRestore, ChevronDown, Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormError } from "@/components/ui/FormError";
import { Menu } from "@/components/ui/Popover";
import { toast } from "@/components/ui/Toast";
import { useAsyncButton } from "@/components/ui/useAsyncButton";
import { api, type ApiFailure } from "@/lib/client/api";
import { forgetCourses } from "@/lib/client/courses";
import { openPanel } from "@/lib/client/panel";
import type { Course } from "@/lib/data/courses";
import { useArchive } from "./useArchive";

/** Edit, archive and delete, behind `Course options`. */
export function CourseMenu({ course }: { course: Course }) {
  const { id, name, archivedAt } = course;
  const router = useRouter();
  const setArchived = useArchive(course);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<ApiFailure | null>(null);
  const remove = useAsyncButton();
  const archive = useAsyncButton();

  const deleteCourse = async () => {
    setError(null);
    const answer = await api("DELETE", `/api/courses/${id}`);
    if (!answer.ok && answer.error.code !== "not_found") {
      setError(answer.error);
      return false;
    }
    forgetCourses();
    toast({ title: `${name} deleted. Its deadlines are still in your calendar.` });
    // In the place of this page, so Back does not lead to a course that is gone.
    router.replace("/courses");
    return true;
  };

  return (
    <>
      <Menu
        label="Course options"
        trigger={(props) => (
          <Button {...props} size="s" iconEnd={<ChevronDown />} aria-label="Course options">
            <span className="max-sm:hidden">Course options</span>
            <span className="sm:hidden">Options</span>
          </Button>
        )}
        items={[
          { label: "Edit course", icon: <Pencil aria-hidden="true" />, onSelect: () => openPanel({ edit: "course" }) },
          archivedAt
            ? { label: "Restore course", icon: <ArchiveRestore aria-hidden="true" />, onSelect: () => void setArchived(false) }
            : { label: "Archive course", icon: <Archive aria-hidden="true" />, onSelect: () => void setArchived(true) },
          "rule",
          {
            label: "Delete course",
            icon: <Trash2 aria-hidden="true" />,
            strong: true,
            onSelect: () => {
              setError(null);
              setAsking(true);
            },
          },
        ]}
      />
      <Dialog
        open={asking}
        onClose={() => setAsking(false)}
        title={`Delete ${name}?`}
        description="This deletes its grades, class times and attendance. Its deadlines stay in your calendar, without a course. You cannot undo this."
        footer={
          <>
            <Button data-autofocus onClick={() => setAsking(false)}>
              Keep it
            </Button>
            {archivedAt ? null : (
              <Button
                state={archive.state}
                onClick={() =>
                  void archive.run(async () => {
                    const worked = await setArchived(true);
                    if (worked) setAsking(false);
                    return worked;
                  })
                }
              >
                Archive instead
              </Button>
            )}
            <Button variant="danger" state={remove.state} onClick={() => void remove.run(deleteCourse)}>
              Delete course
            </Button>
          </>
        }
      >
        {archivedAt ? null : <p>To keep the grades, archive it.</p>}
        {error ? <FormError error={error} /> : null}
      </Dialog>
    </>
  );
}
