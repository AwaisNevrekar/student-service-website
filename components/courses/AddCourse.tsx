"use client";

import { Plus } from "lucide-react";
import { openAddOf } from "@/components/shell/addKind";
import { Button } from "@/components/ui/Button";

export function AddCourse() {
  return (
    <Button variant="accent" iconStart={<Plus />} className="w-full sm:w-auto" onClick={() => openAddOf("course")}>
      Add a course
    </Button>
  );
}
