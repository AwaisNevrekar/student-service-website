import { openPanel } from "@/lib/client/panel";
import type { Item } from "./items";

/** A weekly class has a panel of its own, everything else opens the event panel. */
export function openItem({ id, lesson }: Item): void {
  if (lesson) openPanel({ class: lesson.meetingId, on: lesson.heldOn });
  else openPanel({ event: id });
}
