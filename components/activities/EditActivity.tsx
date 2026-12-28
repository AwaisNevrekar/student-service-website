"use client";

import { FileQuestion } from "lucide-react";
import dynamic from "next/dynamic";
import { FormSheet } from "@/components/forms/FormSheet";
import { Button } from "@/components/ui/Button";
import { EmptyState, Loading, Skeleton } from "@/components/ui/States";
import { closePanel } from "@/lib/client/panel";
import type { Activity } from "@/lib/data/activities";

export const loadForm = () => import("@/components/forms/ActivityForm");
const ActivityForm = dynamic(() => loadForm().then((file) => file.ActivityForm), { ssr: false, loading: () => <Bones /> });

/** `id` null closes it. The page has every activity, so there is nothing to wait for. */
export function EditActivity({ id, activity }: { id: string | null; activity?: Activity }) {
  return (
    <FormSheet open={id !== null} onClose={closePanel} title="Edit activity">
      {activity ? (
        <ActivityForm key={activity.id} activity={activity} onDone={closePanel} />
      ) : id !== null ? (
        <EmptyState title="We could not find this." icon={<FileQuestion />} actions={<Button onClick={closePanel}>Close</Button>}>
          <p role="alert">It may have been deleted.</p>
        </EmptyState>
      ) : null}
    </FormSheet>
  );
}

/** The shape of the form, so nothing moves when it is there. */
function Bones() {
  return (
    <Loading label="Loading" className="grid gap-5">
      {["w-full", "w-full", "w-full", "w-2/3"].map((width, i) => (
        <div key={i}>
          <Skeleton className="w-24" />
          <Skeleton shape="block" className={`mt-2 h-12 ${width}`} />
        </div>
      ))}
    </Loading>
  );
}
