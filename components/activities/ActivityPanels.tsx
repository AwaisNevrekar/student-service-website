"use client";

import { FileDown } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { useAddress } from "@/lib/client/address";
import { openPanel } from "@/lib/client/panel";
import type { Activity } from "@/lib/data/activities";

const loadEdit = () => import("./EditActivity");
const loadExport = () => import("./ExportSheet");
const EditActivity = dynamic(() => loadEdit().then((file) => file.EditActivity), { ssr: false });
const ExportSheet = dynamic(() => loadExport().then((file) => file.ExportSheet), { ssr: false });

/** An address that no activity can have is ignored (docs/ux/NAVIGATION.md section 9). */
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function ExportButton() {
  return (
    <Button iconStart={<FileDown />} onClick={() => openPanel({ panel: "export" })}>
      Export
    </Button>
  );
}

/** `?activity=<id>` to read and change one, `?panel=export` for the CV text. Newest first, as the page has them. */
export function ActivityPanels({ activities }: { activities: readonly Activity[] }) {
  const params = useAddress();
  const wanted = params.get("activity");
  const id = wanted !== null && ID.test(wanted) ? wanted.toLowerCase() : null;
  const exporting = params.get("panel") === "export" && activities.length > 0;

  // Once opened a panel stays, so that it can also be seen closing.
  const [used, setUsed] = useState({ edit: id !== null, export: exporting });
  if ((id !== null && !used.edit) || (exporting && !used.export)) {
    setUsed({ edit: used.edit || id !== null, export: used.export || exporting });
  }

  // Fetched while the page has nothing else to do, so the first press is instant.
  useEffect(() => {
    const early = () => {
      void loadEdit().then((file) => file.loadForm());
      void loadExport();
    };
    if (!("requestIdleCallback" in window)) {
      const timer = setTimeout(early, 2000);
      return () => clearTimeout(timer);
    }
    const idle = requestIdleCallback(early, { timeout: 4000 });
    return () => cancelIdleCallback(idle);
  }, []);

  return (
    <>
      {used.edit ? <EditActivity id={id} activity={activities.find((one) => one.id === id)} /> : null}
      {used.export ? <ExportSheet open={exporting} activities={activities} /> : null}
    </>
  );
}
