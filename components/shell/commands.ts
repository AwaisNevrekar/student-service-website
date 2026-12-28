import {
  Archive,
  Download,
  FileDown,
  Keyboard,
  KeyRound,
  LogOut,
  Moon,
  Settings,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { CATEGORY_WORDS, KIND_ICONS } from "@/components/forms/kinds";
import { EVENT_NAMES } from "@/components/forms/eventNames";
import { toast } from "@/components/ui/Toast";
import { download } from "@/lib/client/api";
import { closePanel, openPanel } from "@/lib/client/panel";
import type { SearchResults } from "@/lib/data/search";
import { formatDay } from "@/lib/logic";
import { ADD_KINDS, ADD_WORDS, openAddOf } from "./addKind";
import { PLACES } from "./places";
import { signOut } from "./signOut";

/** One row of the search panel. */
export interface Row {
  id: string;
  icon: LucideIcon;
  title: string;
  /** What it is, in words, and one detail. */
  kind?: string;
  detail?: string;
  /** Closes or replaces the search panel, whatever it does. */
  run: () => void;
}

export interface Group {
  name: string;
  rows: Row[];
}

type Go = (href: string) => void;

/** Closes the panel first, and acts when it is out of the way. */
function afterClosing(act: () => void): void {
  closePanel();
  setTimeout(act, 60);
}

async function getCalendarFile(): Promise<void> {
  const answer = await download("GET", "/api/calendar/export");
  if (answer.ok) toast({ title: "Your file is ready. Check your downloads." });
  else {
    const title = answer.error.code === "rate_limited" ? answer.error.message : "We could not make the file. Try again.";
    toast({ title, tone: "problem" });
  }
}

export function commandGroups({ go, dark, switchTheme }: { go: Go; dark: boolean; switchTheme: () => void }) {
  const place = (href: string, title: string, icon: LucideIcon): Row => ({ id: href, icon, title, run: () => go(href) });
  const actions: Row[] = ADD_KINDS.map((kind) => ({
    id: `add-${kind}`,
    icon: KIND_ICONS[kind],
    title: ADD_WORDS[kind].action,
    run: () => openAddOf(kind),
  }));
  const places: Row[] = [
    ...PLACES.map(({ href, label, icon }) => place(href, label, icon)),
    place("/courses?archived=1", "Archived courses", Archive),
    place("/settings", "Settings", Settings),
  ];
  /** Only when the typed words match. */
  const hidden: Row[] = [
    {
      id: "theme",
      icon: dark ? Sun : Moon,
      title: dark ? "Switch to light theme" : "Switch to dark theme",
      run: () => afterClosing(switchTheme),
    },
    { id: "calendar-file", icon: Download, title: "Download calendar file", run: () => afterClosing(() => void getCalendarFile()) },
    {
      id: "export",
      icon: FileDown,
      title: "Export activities",
      run: () => (location.pathname === "/activities" ? openPanel({ panel: "export" }) : go("/activities?panel=export")),
    },
    place("/settings#password", "Change password", KeyRound),
    { id: "shortcuts", icon: Keyboard, title: "Keyboard shortcuts", run: () => openPanel({ panel: "shortcuts" }) },
    { id: "sign-out", icon: LogOut, title: "Sign out", run: () => void signOut() },
  ];
  return { actions, places, hidden };
}

const wordsOf = (text: string): string[] => text.toLowerCase().split(/\s+/).filter(Boolean);

/** Every typed word starts a word of the title: "add ex" finds "Add an exam". */
export function matches(title: string, typed: string): boolean {
  const words = wordsOf(title);
  return wordsOf(typed).every((part) => words.some((word) => word.startsWith(part)));
}

export function resultGroups(found: SearchResults, go: Go, timeZone: string, today: string): Group[] {
  return [
    {
      name: "Courses",
      rows: found.courses.map(({ id, name, code, archived }) => ({
        id: `course-${id}`,
        icon: KIND_ICONS.course,
        title: name,
        kind: archived ? "Archived course" : "Course",
        detail: code,
        run: () => go(`/courses/${id}`),
      })),
    },
    {
      name: "Calendar",
      rows: found.events.map(({ id, type, title, startsAt }) => ({
        id: `event-${id}`,
        icon: KIND_ICONS[type],
        title,
        kind: EVENT_NAMES[type],
        detail: formatDay(new Date(startsAt), timeZone, today),
        run: () => go(`/calendar?event=${id}`),
      })),
    },
    {
      name: "Activities",
      rows: found.activities.map(({ id, category, title, organisation }) => ({
        id: `activity-${id}`,
        icon: KIND_ICONS.activity,
        title,
        kind: CATEGORY_WORDS[category],
        detail: organisation,
        run: () => go(`/activities?activity=${id}`),
      })),
    },
  ].filter(({ rows }) => rows.length > 0);
}
