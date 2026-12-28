import { Award, BookOpen, CalendarClock, CalendarDays, type LucideIcon } from "lucide-react";

export interface Place {
  label: string;
  href: string;
  icon: LucideIcon;
}

/** The main navigation, in its fixed order (docs/ux/NAVIGATION.md section 2). Keys 1 to 4 follow it. */
export const PLACES: readonly Place[] = [
  { label: "Today", href: "/dashboard", icon: CalendarClock },
  { label: "Calendar", href: "/calendar", icon: CalendarDays },
  { label: "Courses", href: "/courses", icon: BookOpen },
  { label: "Activities", href: "/activities", icon: Award },
];

const holds = (href: string, pathname: string): boolean => pathname === href || pathname.startsWith(`${href}/`);

/** The place a page belongs to, or null (Settings). A course page keeps Courses. */
export const placeOf = (pathname: string): Place | null => PLACES.find(({ href }) => holds(href, pathname)) ?? null;

/** The name in the top bar of a phone. */
export const pageName = (pathname: string): string =>
  placeOf(pathname)?.label ?? (holds("/settings", pathname) ? "Settings" : "");
