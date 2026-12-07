import type { IconName } from "../ui/icon";

export type NavItem = { href: string; label: string; icon: IconName; match?: string[]; note?: string };
export type NavSection = { id: "today" | "study" | "exams" | "life" | "campus"; label: string; icon: IconName; items: NavItem[] };

/** The five sections of the one bar (docs/34 phase 1). Every page is reachable from here with the AI layer off. */
export const sections: NavSection[] = [
  { id: "today", label: "Today", icon: "home", items: [
    { href: "/portal/student", label: "Home", icon: "home", note: "Your day, and where every request opens" },
    { href: "/portal/student/planner", label: "Planner", icon: "tasks", note: "Your tasks" },
  ] },
  { id: "study", label: "Study", icon: "book", items: [
    { href: "/portal/student/subjects", label: "Subjects", icon: "book", match: ["/portal/student/courses"] },
    { href: "/portal/student/timetable", label: "Timetable", icon: "grid" },
    { href: "/portal/student/attendance", label: "Attendance", icon: "pulse" },
    { href: "/portal/student/pyqs", label: "Practice papers", icon: "document" },
  ] },
  { id: "exams", label: "Exams", icon: "exam", items: [
    { href: "/portal/student/exams", label: "Exams", icon: "exam" },
    { href: "/portal/student/results", label: "Results", icon: "award" },
  ] },
  { id: "life", label: "Life", icon: "wallet", items: [
    { href: "/portal/student/fees", label: "Fees", icon: "wallet" },
    { href: "/portal/student/placements", label: "Placements", icon: "briefcase" },
    { href: "/portal/student/requests", label: "Requests", icon: "inbox" },
    { href: "/portal/student/campus", label: "Campus hub", icon: "building" },
  ] },
  { id: "campus", label: "Campus", icon: "building", items: [
    { href: "/notices", label: "Notices", icon: "bell" },
    { href: "/calendar", label: "Calendar", icon: "calendar" },
    { href: "/campus", label: "Campus", icon: "building" },
    { href: "/library", label: "Library", icon: "book" },
    { href: "/contact", label: "Contact", icon: "inbox" },
    { href: "/policies", label: "Policies", icon: "document" },
    { href: "/academics/courses", label: "Course catalogue", icon: "grid" },
    { href: "/help", label: "Help", icon: "spark" },
  ] },
];

export const isActive = (path: string, item: NavItem) =>
  path === item.href || (item.href !== "/portal/student" && path.startsWith(item.href + "/")) || Boolean(item.match?.some((m) => path === m || path.startsWith(m + "/")));

export const sectionOf = (path: string) => sections.find((s) => s.items.some((i) => isActive(path, i)))?.id ?? null;
