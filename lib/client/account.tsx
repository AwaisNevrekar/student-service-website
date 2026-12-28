"use client";

import { createContext, useContext, type ReactNode } from "react";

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

export function AccountProvider({ account, children }: { account: Account; children: ReactNode }) {
  return <AccountContext value={account}>{children}</AccountContext>;
}

export function useAccount(): Account {
  const account = useContext(AccountContext);
  if (!account) throw new Error("useAccount() needs the (app) layout around it");
  return account;
}
