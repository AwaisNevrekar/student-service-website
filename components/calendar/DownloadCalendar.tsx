"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { toast } from "@/components/ui/Toast";
import { useAsyncButton } from "@/components/ui/useAsyncButton";
import { download } from "@/lib/client/api";
import styles from "./calendar.module.css";

/** The deadlines, events and reminders as an .ics file (docs/ux/COPY.md 5.6). */
export function DownloadCalendar() {
  const save = useAsyncButton();
  const run = async () => {
    const answer = await download("GET", "/api/calendar/export");
    if (answer.ok) toast({ title: "Your file is ready. Check your downloads." });
    else toast({ title: "We could not make the file. Try again.", tone: "problem" });
    return answer.ok;
  };
  return (
    <div className={styles.file}>
      <Button iconStart={<Download />} state={save.state} aria-describedby="calendar-file" onClick={() => void save.run(run)}>
        Download calendar file
      </Button>
      <p id="calendar-file">Your deadlines and events with their reminders, to open in another calendar app. Some apps leave the reminders out, so check one after you add the file. It does not update by itself.</p>
    </div>
  );
}
