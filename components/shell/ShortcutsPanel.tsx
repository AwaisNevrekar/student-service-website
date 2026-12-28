"use client";

import { Dialog } from "@/components/ui/Dialog";
import { Switch } from "@/components/ui/Field";
import { closePanel } from "@/lib/client/panel";
import { setSingleKeys, useCommandKey, useSingleKeysOn } from "@/lib/client/shortcuts";
import styles from "./panels.module.css";
import shell from "./shell.module.css";

/** Each row: the keys, and what they do (docs/ux/NAVIGATION.md section 7). */
const GROUPS: { name: string | null; rows: [keys: string[], does: string][] }[] = [
  {
    name: null,
    rows: [
      [["Ctrl K"], "Open or close search"],
      [["/"], "Open search"],
      [["N"], "Add"],
      [["1", "2", "3", "4"], "Today, Calendar, Courses, Activities"],
      [["?"], "Show the shortcuts"],
      [["Esc"], "Close the top panel or menu"],
    ],
  },
  {
    name: "Calendar",
    rows: [
      [["T"], "Go to today"],
      [["M", "W", "A"], "Month, Week, Agenda"],
      [["Arrows"], "Move by day"],
      [["Page Up", "Page Down"], "Previous, next month"],
      [["Enter"], "Select the day"],
    ],
  },
];

export function ShortcutsPanel({ open }: { open: boolean }) {
  const on = useSingleKeysOn();
  const command = useCommandKey();
  return (
    <Dialog open={open} onClose={closePanel} title="Keyboard shortcuts" className={shell.instant}>
      <Switch
        label="Single-key shortcuts"
        hint="Turn this off if you use speech control or press keys by accident."
        checked={on}
        onChange={(event) => setSingleKeys(event.target.checked)}
      />
      {GROUPS.map(({ name, rows }) => (
        <section key={name ?? "all"} className={styles.keys}>
          {name ? <h3 className="text-l">{name}</h3> : null}
          <dl>
            {rows.map(([keys, does]) => (
              <div key={does} className={styles.keyRow}>
                <dt>
                  {keys.map((key) => (
                    <kbd key={key} className={shell.key}>
                      {key.replace("Ctrl", command)}
                    </kbd>
                  ))}
                </dt>
                <dd>{does}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </Dialog>
  );
}
