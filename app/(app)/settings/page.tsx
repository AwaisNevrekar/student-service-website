import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { DeleteAccount } from "@/components/settings/DeleteAccount";
import { PasswordForm } from "@/components/settings/PasswordForm";
import { SectionList, type Section } from "@/components/settings/SectionList";
import { CalendarSettings, ReminderSettings } from "@/components/settings/SettingsForm";
import styles from "@/components/settings/settings.module.css";
import { zoneGroups } from "@/components/settings/zones";
import { Card } from "@/components/ui/Card";
import { requireUser } from "@/lib/auth/require-user";

export const metadata: Metadata = { title: "Settings" };

const SECTIONS = [
  { id: "reminders", title: "Reminders" },
  { id: "calendar", title: "Calendar and classes" },
  { id: "account", title: "Account" },
  { id: "password", title: "Password" },
  { id: "delete", title: "Delete account" },
] as const satisfies readonly Section[];

export default async function SettingsPage() {
  const { username, email, timezone } = await requireUser();
  const content: Record<(typeof SECTIONS)[number]["id"], ReactNode> = {
    reminders: <ReminderSettings />,
    calendar: <CalendarSettings zones={zoneGroups(timezone)} />,
    account: (
      <>
        <dl className={styles.facts}>
          <div>
            <dt>Username</dt>
            <dd>{username}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{email}</dd>
          </div>
        </dl>
        <p className={styles.small}>
          These cannot be changed here. See what we store on the{" "}
          <Link href="/privacy" className="link">
            Privacy page
          </Link>
          .
        </p>
      </>
    ),
    password: <PasswordForm />,
    delete: (
      <div className={styles.last}>
        <p>Deletes your account and everything in it.</p>
        <DeleteAccount />
      </div>
    ),
  };
  return (
    <div className={styles.page}>
      <h1 tabIndex={-1} className="enter-settle">Settings</h1>
      <SectionList sections={SECTIONS} />
      <div className={`${styles.sections} enter-rise enter-1`}>
        {SECTIONS.map(({ id, title }) => (
          <Card key={id} as="section" id={id} aria-labelledby={`${id}-title`} pad="none" className={styles.section}>
            <h2 id={`${id}-title`}>{title}</h2>
            <div className={styles.body}>{content[id]}</div>
          </Card>
        ))}
      </div>
    </div>
  );
}
