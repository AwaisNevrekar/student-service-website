"use client";

import { PageFailed } from "@/components/shell/PageFailed";

export default function CalendarError({ retry }: { error: unknown; retry: () => void }) {
  return <PageFailed thing="your calendar" retry={retry} />;
}
