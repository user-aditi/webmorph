import type { IconName } from "../ui/icon";
export type NavItem = { href: string; label: string; icon: IconName; match?: string[] };
export const navGroups: { label: string; items: NavItem[] }[] = [
  { label: "Today", items: [
    { href: "/portal/student", label: "Home", icon: "home" },
  ] },
  { label: "Academics", items: [
    { href: "/portal/student/subjects", label: "Subjects", icon: "book", match: ["/portal/student/courses", "/portal/student/pyqs"] },
    { href: "/portal/student/timetable", label: "Timetable", icon: "grid" },
    { href: "/portal/student/attendance", label: "Attendance", icon: "pulse" },
    { href: "/portal/student/exams", label: "Exams", icon: "exam" },
    { href: "/portal/student/results", label: "Results", icon: "award" },
  ] },
  { label: "Life", items: [
    { href: "/portal/student/placements", label: "Placements", icon: "briefcase" },
    { href: "/portal/student/fees", label: "Fees", icon: "wallet" },
    { href: "/portal/student/requests", label: "Requests", icon: "inbox" },
    { href: "/notices", label: "Notices", icon: "bell" },
    { href: "/portal/student/campus", label: "Campus", icon: "building", match: ["/calendar", "/campus", "/library", "/contact", "/policies"] },
  ] },
];
export const isActive = (path: string, item: NavItem) =>
  path === item.href || (item.href !== "/portal/student" && path.startsWith(item.href + "/")) || Boolean(item.match?.some((m) => path === m || path.startsWith(m + "/")));
