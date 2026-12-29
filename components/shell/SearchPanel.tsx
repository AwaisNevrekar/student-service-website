"use client";

import { CornerDownLeft, FileText, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { IconButton } from "@/components/ui/Button";
import { setPresence } from "@/components/ui/presence";
import { Skeleton } from "@/components/ui/States";
import { switchTheme, useIsDark } from "@/components/ui/themeSwitch";
import { Toaster, toastsFollow } from "@/components/ui/Toast";
import { useAccount } from "@/lib/client/account";
import { api, type ApiFailure } from "@/lib/client/api";
import { closePanel } from "@/lib/client/panel";
import type { SearchResults } from "@/lib/data/search";
import { localDate } from "@/lib/logic";
import { openAddOf } from "./addKind";
import { commandGroups, matches, resultGroups, type Group, type Row } from "./commands";
import styles from "./search.module.css";

const ASK_FROM = 2;
const WAIT_MS = 300;
/** The limits of the route and of a title. */
const MAX_QUERY = 80;

/** Search and command palette. The dialog stays; what is inside starts afresh every time it opens. */
export function SearchPanel({ open }: { open: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [round, setRound] = useState(0);
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setRound(round + 1);
  }

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setPresence(
      el,
      open,
      () => {
        el.showModal();
        el.querySelector("input")?.focus({ preventScroll: true });
      },
      () => {
        el.close();
        toastsFollow(el, "closed");
      },
    );
    toastsFollow(el, open ? "open" : "closing");
  }, [open]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onCancel = (event: Event) => {
      event.preventDefault();
      closePanel();
    };
    const onPress = (event: PointerEvent) => {
      if (event.target === el) closePanel(); // the content covers the whole box, so this is the backdrop
    };
    el.addEventListener("cancel", onCancel);
    el.addEventListener("pointerdown", onPress);
    return () => {
      el.removeEventListener("cancel", onCancel);
      el.removeEventListener("pointerdown", onPress);
      if (el.open) el.close();
      el.dataset.state = "closed"; // see Dialog.tsx
      toastsFollow(el, "closed");
    };
  }, []);

  return (
    <dialog ref={ref} className={`${styles.panel} mat-card raise-l`} aria-label="Search">
      <Palette key={round} />
      <Toaster inDialog />
    </dialog>
  );
}

type Answer = { query: string; found: SearchResults | null; error: ApiFailure | null };

/** Asks 300 ms after the last key, and drops the older question. */
function useServerSearch(query: string): Answer | null {
  const [answer, setAnswer] = useState<Answer | null>(null);
  useEffect(() => {
    if (query.length < ASK_FROM) return;
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      const result = await api<SearchResults>("GET", `/api/search?q=${encodeURIComponent(query)}`, undefined, { signal: stop.signal });
      if (result.ok) setAnswer({ query, found: result.data, error: null });
      else if (result.error.code !== "aborted") setAnswer({ query, found: null, error: result.error });
    }, WAIT_MS);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [query]);
  return query.length >= ASK_FROM && answer?.query === query ? answer : null;
}

function errorText(error: ApiFailure): string {
  if (error.code !== "rate_limited") return "Search is not working right now. Try again in a moment.";
  return `You are searching very fast. Wait ${error.wait ?? "a little"} and try again.`;
}

function Palette() {
  const id = useId();
  const router = useRouter();
  const dark = useIsDark();
  const { timezone } = useAccount();
  const [today] = useState(() => localDate(new Date(), timezone));
  const [text, setText] = useState("");
  const [picked, setPicked] = useState(0);
  const list = useRef<HTMLDivElement>(null);

  const query = text.trim().replace(/\s+/g, " ").slice(0, MAX_QUERY);
  const answer = useServerSearch(query);
  const waiting = query.length >= ASK_FROM && answer === null;

  // The new page takes the place of the search step, so Back goes to where the student was.
  const go = (href: string) => router.replace(href);
  const { actions, places, hidden } = commandGroups({ go, dark, switchTheme: () => switchTheme() });
  const fits = (row: Row) => matches(row.title, query);
  const own: Group[] =
    query === ""
      ? [
          { name: "Actions", rows: actions },
          { name: "Go to", rows: places },
        ]
      : [
          { name: "Actions", rows: [...actions, ...hidden].filter(fits) },
          { name: "Go to", rows: places.filter(fits) },
        ].filter(({ rows }) => rows.length > 0);
  const groups = [...own, ...(answer?.found ? resultGroups(answer.found, go, timezone, today) : [])];
  const nothing = answer?.found !== null && answer !== null && groups.length === 0;
  if (nothing) {
    const title = `Add "${query}" as an assignment`;
    groups.push({ name: "Actions", rows: [{ id: "add-this", icon: FileText, title, run: () => openAddOf("assignment", query) }] });
  }
  const rows = groups.flatMap((group) => group.rows);
  const at = Math.min(picked, rows.length - 1);
  const current = rows[at];
  const optionId = (row: Row) => `${id}-${row.id}`;

  const move = (to: number) => {
    const next = (to + rows.length) % rows.length;
    setPicked(next);
    const row = rows[next];
    if (row) document.getElementById(optionId(row))?.scrollIntoView({ block: "nearest" });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing || rows.length === 0) return;
    if (event.key === "ArrowDown") move(at + 1);
    else if (event.key === "ArrowUp") move(at - 1);
    else if (event.key === "Enter") current?.run();
    else return;
    event.preventDefault();
  };

  const count = nothing ? 0 : rows.length;
  const spoken = query === "" ? "" : waiting ? "Searching" : nothing ? `Nothing found for "${query}".` : `${count} ${count === 1 ? "result" : "results"}`;

  return (
    <div className={styles.inner}>
      <div className={styles.head}>
        <Search aria-hidden="true" />
        <input
          type="text"
          role="combobox"
          aria-label="Search or type a command"
          placeholder="Search or type a command"
          aria-expanded="true"
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={current ? optionId(current) : undefined}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="go"
          value={text}
          onKeyDown={onKeyDown}
          onChange={(event) => {
            setText(event.target.value);
            setPicked(0);
            list.current?.scrollTo({ top: 0 });
          }}
        />
        <IconButton label="Close" onClick={closePanel}>
          <X aria-hidden="true" />
        </IconButton>
      </div>
      <p className="sr-only" role="status">
        {spoken}
      </p>
      <div ref={list} className={styles.body}>
        {nothing ? (
          <div className={styles.message}>
            <p className={styles.strong}>Nothing found for &quot;{query}&quot;.</p>
            <p>Check the spelling, or search for one word.</p>
          </div>
        ) : null}
        <div id={`${id}-list`} role="listbox" aria-label="Results">
          {groups.map((group) => (
            <div key={group.name} role="group" aria-labelledby={`${id}-${group.name}`} className={styles.group}>
              <p id={`${id}-${group.name}`} className={`${styles.groupName} label`}>
                {group.name}
              </p>
              {group.rows.map((row) => {
                const Icon = row.icon;
                const chosen = row === current;
                return (
                  <div
                    key={row.id}
                    id={optionId(row)}
                    role="option"
                    aria-selected={chosen}
                    className={styles.row}
                    onPointerMove={() => chosen || setPicked(rows.indexOf(row))}
                    onPointerDown={(event) => event.preventDefault() /* the cursor stays in the field */}
                    onClick={row.run}
                  >
                    <Icon aria-hidden="true" />
                    <span className={styles.title}>{row.title}</span>
                    {row.kind ? (
                      <span className={styles.meta}>
                        <span>{row.kind}</span>
                        {row.detail ? <span>{row.detail}</span> : null}
                      </span>
                    ) : null}
                    <CornerDownLeft className={styles.enter} aria-hidden="true" />
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        {waiting ? (
          <div className={styles.waiting} aria-hidden="true">
            <Skeleton className="w-2/3" />
            <Skeleton className="w-1/2" />
            <Skeleton className="w-3/5" />
          </div>
        ) : null}
        {answer?.error ? (
          <p role="alert" className={`${styles.message} ${styles.strong}`}>
            {errorText(answer.error)}
          </p>
        ) : null}
      </div>
    </div>
  );
}
