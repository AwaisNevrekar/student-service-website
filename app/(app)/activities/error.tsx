"use client";

import { PageFailed } from "@/components/shell/PageFailed";

export default function ActivitiesError({ retry }: { error: unknown; retry: () => void }) {
  return <PageFailed thing="your activities" retry={retry} />;
}
