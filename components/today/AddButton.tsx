"use client";

import { Plus } from "lucide-react";
import { ADD_WORDS, openAddOf, type AddKind } from "@/components/shell/addKind";
import { Button } from "@/components/ui/Button";

/** Opens the Add panel on one kind, from an empty state. */
export function AddButton({ kind, accent = false, size = "m" }: { kind: AddKind; accent?: boolean; size?: "s" | "m" }) {
  return (
    <Button variant={accent ? "accent" : "secondary"} size={size} iconStart={<Plus />} onClick={() => openAddOf(kind)}>
      {ADD_WORDS[kind].action}
    </Button>
  );
}
