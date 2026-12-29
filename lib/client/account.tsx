"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { actFor } from "./api";
import { useSameStudent } from "./session";

/** What client components may know about the signed-in student. The `(app)` layout provides it. */
export interface Account {
  username: string;
  email: string;
  timezone: string;
  /** 0 Sunday to 6 Saturday. */
  weekStart: number;
  defaultMinAttendance: number;
  /** Minutes before the start. */
  defaultReminderOffsets: number[];
  emailReminders: boolean;
}

const AccountContext = createContext<Account | null>(null);

/** Also keeps this tab with its student: see `actFor()` and `useSameStudent()`. */
export function AccountProvider({ account, children }: { account: Account; children: ReactNode }) {
  const { username } = account;
  useEffect(() => actFor(username), [username]);
  useSameStudent();
  return <AccountContext value={account}>{children}</AccountContext>;
}

export function useAccount(): Account {
  const account = useContext(AccountContext);
  if (!account) throw new Error("useAccount() needs the (app) layout around it");
  return account;
}
