import type { CourseFormProps } from "@/components/forms/CourseForm";
import { openPanel } from "@/lib/client/panel";
import type { ComponentInput } from "@/lib/schemas/grades";

/** What a panel starts with. Handed over in memory: the address says only which panel is open. */
export interface PanelStart {
  /** Add a part: the kind, whose word is also the name. */
  kind?: ComponentInput["kind"];
  /** Edit course: the field with the cursor. */
  startAt?: CourseFormProps["startAt"];
}

let start: PanelStart = {};
export const readStart = (): PanelStart => start;
export const forgetStart = (): void => {
  start = {};
};

export function openWith(panel: Parameters<typeof openPanel>[0], next: PanelStart): void {
  start = next;
  openPanel(panel);
}
