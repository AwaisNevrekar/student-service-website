"use client";

import { PageFailed } from "@/components/shell/PageFailed";

export default function PageError({ retry }: { error: unknown; retry: () => void }) {
  return <PageFailed thing="this page" retry={retry} />;
}
