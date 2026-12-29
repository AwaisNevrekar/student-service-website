"use client";

import { PageFailed } from "@/components/shell/PageFailed";

export default function SettingsError({ retry }: { error: unknown; retry: () => void }) {
  return <PageFailed thing="your settings" retry={retry} />;
}
