"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "../ui/icon";
import { SignOutButton } from "../portal/portal-controls";
import { CommandBar } from "./command-bar";
import { isActive, navGroups, type NavItem } from "./nav";
import { useActiveTask } from "./active-task";
import { TaskStrip, taskSources } from "./task-strip";
import type { IntentId } from "../../morph/catalog";
import type { AiStatus } from "../../morph/server/ai-status";
import { DisplaySync, DisplayToggles } from "./display-settings";
import type { Display } from "../../morph/display";

export function Brand() {
  return <Link className="brand" href="/portal/student" aria-label="CampusMorph home"><Logo/><span className="brand-word">Campus<em>Morph</em></span></Link>;
}

/** The mark, "Arcade m": two campus arches form an ink "m" on a paper tile, with one signal dot. Kept in step with app/icon.svg. */
export function Logo({ size = 30 }: { size?: number }) {
  return <svg className="brand-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
    <rect width="32" height="32" rx="9" fill="#f3efe7"/>
    <path d="M6.5 25V15a4.75 4.75 0 0 1 9.5 0v10M16 15a4.75 4.75 0 0 1 9.5 0v10" fill="none" stroke="#16171b" strokeWidth="3" strokeLinecap="round"/>
    <circle cx="25.5" cy="7.5" r="2.4" fill="#ff5a1f"/>
  </svg>;
}

/** One navigation, across the top on every page; a drawer on phones. */
export function AppShell({ name, userId, recent, predicted, today, demo = null, display, ai, saved = [], children }: { name: string; userId: string; recent: { q: string; intent: IntentId }[]; predicted: { q: string; intent: IntentId; reason: string }[]; today: string; demo?: string | null; display: Display; ai: AiStatus; saved?: { name: string; href: string }[]; children: React.ReactNode }) {
  const path = usePathname();
  // The drawer belongs to the path it was opened on, so navigating closes it without an effect.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;
  const setOpen = (value: boolean) => setOpenOn(value ? path : null);
  // Move focus into the drawer when it opens, so keyboard and screen-reader users land in it.
  useEffect(() => { if (open) document.querySelector<HTMLElement>("#drawer a")?.focus(); }, [open]);
  useEffect(() => {
    // Device class feeds server-side composition (fewer, narrower steps on phones).
    const set = () => { const d = innerWidth < 700 ? "mobile" : innerWidth < 1100 ? "tablet" : "desktop"; document.cookie = `cm-device=${d}; path=/; max-age=31536000; samesite=lax`; };
    set(); addEventListener("resize", set); return () => removeEventListener("resize", set);
  }, []);
  // The header publishes its real height (sticky offsets use it) and slims its search band once the page scrolls.
  const header = useRef<HTMLElement>(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const el = header.current; if (!el) return;
    const publish = () => document.documentElement.style.setProperty("--header-h", `${Math.round(el.getBoundingClientRect().height)}px`);
    const ro = new ResizeObserver(publish); ro.observe(el); publish();
    const onScroll = () => setCompact((c) => (c ? scrollY > 8 : scrollY > 72));
    onScroll(); addEventListener("scroll", onScroll, { passive: true });
    return () => { ro.disconnect(); removeEventListener("scroll", onScroll); };
  }, []);
  // The active task follows the student across pages: a strip in the header, and its pages marked in the nav.
  const task = useActiveTask(userId);
  const sources = taskSources(task);
  const serves = (item: NavItem) => [...sources].some((src) => isActive(src, item)) || undefined;
  const initials = name.split(" ").map((n) => n[0]).slice(0, 2).join("");
  const morphActive = path === "/portal/student/morph";
  const demoLabel = demo ? "Demo date · " + new Date(demo + "T12:00:00Z").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : null;
  return <div className={"app" + (open ? " nav-open" : "")} onKeyDown={(e) => { if (e.key === "Escape" && open) { setOpen(false); document.querySelector<HTMLElement>(".menu-button")?.focus(); } }}>
    <header className="topbar" ref={header} data-compact={compact || undefined}>
      <div className="topbar-row">
        <button className="menu-button" aria-label={open ? "Close navigation" : "Open navigation"} aria-expanded={open} aria-controls="drawer" onClick={() => setOpen(!open)}><Icon name={open ? "close" : "menu"}/></button>
        <Brand/>
        <nav className="topnav" aria-label="Student navigation">
          {navGroups.map((group, gi) => <span key={group.label} className="topnav-group">
            {gi > 0 && <span className="sep" aria-hidden="true"/>}
            {group.items.map((item) => <Link key={item.href} href={item.href} aria-current={isActive(path, item) ? "page" : undefined} data-task={serves(item)}>{item.label}{serves(item) && <span className="sr-only"> (part of your current task)</span>}</Link>)}
          </span>)}
        </nav>
        <div className="topbar-right">
          <Link className="topbar-planner" href="/portal/student/planner" aria-current={path.startsWith("/portal/student/planner") ? "page" : undefined} data-task={sources.has("/portal/student/planner") || undefined}><Icon name="tasks"/><span>Planner</span>{sources.has("/portal/student/planner") && <span className="sr-only"> (part of your current task)</span>}</Link>
          <details className="account">
            <summary><span className="avatar" aria-hidden="true">{initials}</span><span className="account-name" aria-hidden="true">{name.split(" ")[0]}</span><span className="sr-only">{name.split(" ")[0]}, account menu</span><Icon name="chevron" width={14} height={14}/></summary>
            <div className="account-menu">
              <Link href="/portal/student/profile">My profile</Link>
              <Link href="/portal/student/requests">Service requests</Link>
              <Link href="/account-help">Account help</Link>
              <hr/>
              <DisplayToggles display={display}/>
              <hr/>
              <SignOutButton className="sign-out"/>
            </div>
          </details>
        </div>
      </div>
      <div className="command-band">
        <CommandBar recent={recent} predicted={predicted} today={today} ai={ai} saved={saved}/>
      </div>
      <div className="task-slot"><TaskStrip task={task}/></div>
      <DisplaySync display={display}/>
    </header>
    {open && <button type="button" className="drawer-scrim" aria-label="Close navigation" tabIndex={-1} onClick={() => setOpen(false)}/>}
    <nav id="drawer" className="drawer" aria-label="Student navigation (menu)" data-open={open || undefined}>
      {navGroups.map((group) => <div key={group.label} className="drawer-group">
        <div className="drawer-label">{group.label}</div>
        {group.items.map((item) => <Link key={item.href} href={item.href} aria-current={isActive(path, item) ? "page" : undefined} data-task={serves(item)}><Icon name={item.icon}/>{item.label}{serves(item) && <span className="drawer-task">In your task</span>}</Link>)}
      </div>)}
      {demoLabel && <p className="demo-date drawer-demo">{demoLabel}</p>}
    </nav>
    <main id="main" tabIndex={-1} className="page">{children}</main>
    <footer className="footer"><span>CampusMorph · interfaces that reshape around your intent</span>{demoLabel && <span className="demo-date" title="This demonstration reads records as of a fixed date; the time of day is real.">{demoLabel}</span>}<nav aria-label="Support"><Link href="/portal/student/campus">Campus & resources</Link><Link href="/help">Help</Link><Link href="/disclosures">About this demo</Link></nav></footer>
    <nav className="tabbar" aria-label="Quick navigation">
      <Link href="/portal/student" aria-current={path === "/portal/student" ? "page" : undefined}><Icon name="home"/>Home</Link>
      <Link href="/portal/student/subjects" aria-current={path.startsWith("/portal/student/subjects") ? "page" : undefined}><Icon name="book"/>Subjects</Link>
      <Link href="/portal/student/morph" aria-current={morphActive ? "page" : undefined}><Icon name="spark"/>Morph</Link>
      <Link href="/portal/student/planner" aria-current={path.startsWith("/portal/student/planner") ? "page" : undefined}><Icon name="tasks"/>Planner</Link>
      <button type="button" aria-expanded={open} aria-controls="drawer" onClick={() => setOpen(true)}><Icon name="menu"/>More</button>
    </nav>
  </div>;
}
