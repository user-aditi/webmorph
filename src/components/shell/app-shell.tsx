"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "../ui/icon";
import { SignOutButton } from "../portal/portal-controls";
import { CommandBar } from "./command-bar";
import { isActive, sections, sectionOf, type NavItem, type NavSection } from "./nav";
import { useActiveTask } from "./active-task";
import { TaskStrip, taskSources } from "./task-strip";
import { Brand } from "./logo";
import { DotField } from "./dot-field";
import type { IntentId } from "../../morph/catalog";
import type { AiStatus } from "../../morph/server/ai-status";
import { DisplaySync, DisplayToggles } from "./display-settings";
import type { Display } from "../../morph/display";
import { useCurrentView } from "../../morph/current-view";

type Sheet = "ask" | "study" | "life" | "more" | null;
type Props = {
  name: string; userId: string; recent: { q: string; intent: IntentId }[]; predicted: { q: string; intent: IntentId; reason: string }[];
  today: string; demo?: string | null; display: Display; ai: AiStatus; saved?: { name: string; href: string }[];
  figures?: Record<string, string>; alerts?: string[]; children: React.ReactNode;
};

/**
 * The shell (docs/34 phase 1): one 60 px bar with the logo, five section menus, the Ask pill, Planner, notices and the
 * account menu. Tablets get the sections as a chip row that hides on scroll down. Phones get a 52 px bar that hides on
 * scroll down and a bottom island (Today · Study · Ask · Life · More) whose buttons open sheets. The active task is a
 * floating pill.
 */
export function AppShell({ name, userId, recent, predicted, today, demo = null, display, ai, saved = [], figures = {}, alerts = [], children }: Props) {
  const path = usePathname();
  const view = useCurrentView();
  // Menus and sheets belong to the page they were opened on, so navigating closes them without an effect.
  const [menuOn, setMenuOn] = useState<{ id: string; path: string } | null>(null);
  const menu = menuOn?.path === path ? menuOn.id : null;
  const setMenu = (id: string | null) => setMenuOn(id ? { id, path } : null);
  const [sheetOn, setSheetOn] = useState<{ id: Sheet; path: string } | null>(null);
  const sheet = sheetOn?.path === path ? sheetOn.id : null;
  const setSheet = (id: Sheet) => setSheetOn(id ? { id, path } : null);

  useEffect(() => {
    // Device class feeds server-side composition (fewer, narrower steps on phones).
    const set = () => { const d = innerWidth < 700 ? "mobile" : innerWidth < 1100 ? "tablet" : "desktop"; document.cookie = `cm-device=${d}; path=/; max-age=31536000; samesite=lax`; };
    set(); addEventListener("resize", set); return () => removeEventListener("resize", set);
  }, []);
  // The bar publishes its height (sticky offsets and scroll padding use it). On phones and tablets, scrolling down
  // hides the phone bar or the tablet chip row and scrolling up brings it back (transforms only, nothing reflows).
  const header = useRef<HTMLElement>(null);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const el = header.current; if (!el) return;
    const chips = document.querySelector<HTMLElement>(".chips");
    // Sticky offsets reserve the tablet chip row too (it is display: none elsewhere, so it adds nothing there).
    const publish = () => document.documentElement.style.setProperty("--header-h", `${Math.round(el.getBoundingClientRect().height + (chips?.offsetHeight ?? 0))}px`);
    const ro = new ResizeObserver(publish); ro.observe(el); if (chips) ro.observe(chips); publish();
    let last = scrollY;
    const onScroll = () => { const y = scrollY, d = y - last; if (Math.abs(d) > 6) { setHidden(d > 0 && y > 120); last = y; } };
    addEventListener("scroll", onScroll, { passive: true });
    return () => { ro.disconnect(); removeEventListener("scroll", onScroll); };
  }, []);
  // Close an open menu on a click elsewhere; Escape closes menus and sheets and returns focus.
  useEffect(() => {
    if (!menu && !sheet) return;
    const away = (e: PointerEvent) => { if (menu && !(e.target as HTMLElement).closest(".section-menu")) setMenuOn(null); };
    const esc = (e: KeyboardEvent) => { if (e.key !== "Escape") return; setMenuOn(null); setSheetOn(null); };
    document.addEventListener("pointerdown", away); addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); removeEventListener("keydown", esc); };
  }, [menu, sheet]);
  useEffect(() => { document.documentElement.toggleAttribute("data-sheet-open", Boolean(sheet)); }, [sheet]);
  // The account menu (W-100) closes on a click or tap anywhere else, on Escape (focus back on the avatar) and on
  // navigation, like the section menus.
  const account = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const away = (e: PointerEvent) => { const d = account.current; if (d?.open && !d.contains(e.target as Node)) d.open = false; };
    const esc = (e: KeyboardEvent) => { const d = account.current; if (e.key === "Escape" && d?.open) { d.open = false; d.querySelector("summary")?.focus(); } };
    document.addEventListener("pointerdown", away); addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); removeEventListener("keydown", esc); };
  }, []);
  useEffect(() => { if (account.current) account.current.open = false; }, [path, view]);
  useEffect(() => { if (sheet && sheet !== "ask") document.querySelector<HTMLElement>(".sheet[data-open] a, .sheet[data-open] button")?.focus(); }, [sheet]);

  // The active task follows the student across pages: a floating pill, and its pages marked in the menus.
  const task = useActiveTask(userId);
  const sources = taskSources(task);
  const serves = (item: NavItem) => [...sources].some((src) => isActive(src, item)) || undefined;
  const initials = name.split(" ").map((n) => n[0]).slice(0, 2).join("");
  const current = sectionOf(path);
  const demoLabel = demo ? "Demo date · " + new Date(demo + "T12:00:00Z").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : null;
  const bySection = (id: NavSection["id"]) => sections.find((s) => s.id === id)!;
  const links = (items: NavItem[]) => items.map((item) => <Link key={item.href} href={item.href} className="menu-link" aria-current={isActive(path, item) ? "page" : undefined} data-task={serves(item)} data-alert={alerts.includes(item.href) || undefined}>
    <Icon name={item.icon}/><span className="ml-label">{item.label}{serves(item) && <span className="sr-only"> (part of your current task)</span>}</span>
    {figures[item.href] ? <span className="ml-fig">{figures[item.href]}</span> : item.note ? <span className="ml-note">{item.note}</span> : null}
    {serves(item) && <span className="ml-task" aria-hidden="true">In your task</span>}
  </Link>);
  const sectionMenu = (s: NavSection, variant: "bar" | "chip") => <div key={s.id} className="section-menu" data-variant={variant}>
    <button type="button" className="section-button" aria-expanded={menu === `${variant}:${s.id}`} aria-controls={`menu-${variant}-${s.id}`}
      data-current={current === s.id || undefined} data-task={s.items.some((i) => serves(i)) || undefined} onClick={() => setMenu(menu === `${variant}:${s.id}` ? null : `${variant}:${s.id}`)}>
      {s.label}<Icon name="chevron" width={13} height={13}/>
    </button>
    {menu === `${variant}:${s.id}` && <div className="menu-panel" id={`menu-${variant}-${s.id}`}>{links(s.items)}</div>}
  </div>;

  return <div className="app" data-bar-hidden={hidden || undefined}>
    <DotField/>
    <header className="app-bar" ref={header}>
      <div className="bar-row">
        <Brand page={path + "|" + (view ?? "")} offline={ai === "offline"} ai={ai}/>
        <nav className="sections" aria-label="Student navigation">{sections.map((s) => sectionMenu(s, "bar"))}</nav>
        <div className="ask-host" data-open={sheet === "ask" || undefined}>
          <div className="ask-sheet-head"><b>Ask CampusMorph</b><button type="button" className="icon-button" aria-label="Close" onClick={() => setSheet(null)}><Icon name="close"/></button></div>
          <CommandBar recent={recent} predicted={predicted} today={today} ai={ai} saved={saved} sheetOpen={sheet === "ask"} onOpen={() => { if (innerWidth < 600) setSheet("ask"); }} onClose={() => setSheet(null)}/>
        </div>
        <div className="bar-right">
          <Link className="bar-icon bar-planner" href="/portal/student/planner" aria-label="Planner" aria-current={path.startsWith("/portal/student/planner") ? "page" : undefined} data-task={sources.has("/portal/student/planner") || undefined}><Icon name="tasks"/><span className="bar-icon-label">Planner</span></Link>
          <Link className="bar-icon" href="/notices" aria-label="Notices" aria-current={path.startsWith("/notices") ? "page" : undefined}><Icon name="bell"/></Link>
          <details className="account" ref={account}>
            <summary><span className="avatar" aria-hidden="true">{initials}</span><span className="sr-only">{name.split(" ")[0]}, account menu</span></summary>
            <div className="account-menu">
              <p className="account-who"><b>{name}</b>{demoLabel && <small>{demoLabel}</small>}</p>
              <Link href="/portal/student/profile">My profile</Link>
              <Link href="/portal/student/requests">Service requests</Link>
              <Link href="/account-help">Account help</Link>
              <Link href="/portal/student/morph/evaluation">How Morph is measured</Link>
              <hr/>
              <DisplayToggles display={display}/>
              <hr/>
              <SignOutButton className="sign-out"/>
            </div>
          </details>
        </div>
      </div>
      <DisplaySync display={display}/>
    </header>
    {/* Fixed, so its place here only sets the reading and Tab order: straight after the bar. */}
    <div className="task-dock"><TaskStrip task={task}/></div>
    <nav className="chips" aria-label="Sections">{sections.map((s) => sectionMenu(s, "chip"))}</nav>

    <main id="main" tabIndex={-1} className="page">{children}</main>
    <footer className="footer"><span>CampusMorph · interfaces that reshape around your intent</span>{demoLabel && <span className="demo-date" title="This demonstration reads records as of a fixed date; the time of day is real.">{demoLabel}</span>}<nav aria-label="Support"><Link href="/portal/student/campus">Campus & resources</Link><Link href="/help">Help</Link><Link href="/portal/student/morph/evaluation">How Morph is measured</Link><Link href="/disclosures">About this demo</Link></nav></footer>

    {sheet && sheet !== "ask" && <button type="button" className="sheet-scrim" aria-label="Close" tabIndex={-1} onClick={() => setSheet(null)}/>}
    <div className="sheet" role="dialog" aria-modal="true" aria-label="Study and exams" data-open={sheet === "study" || undefined} hidden={sheet !== "study"}>
      <p className="sheet-label">Study</p>{links(bySection("study").items)}<p className="sheet-label">Exams</p>{links(bySection("exams").items)}
    </div>
    <div className="sheet" role="dialog" aria-modal="true" aria-label="Life" data-open={sheet === "life" || undefined} hidden={sheet !== "life"}>
      <p className="sheet-label">Life</p>{links(bySection("life").items)}
    </div>
    <div className="sheet" role="dialog" aria-modal="true" aria-label="More" data-open={sheet === "more" || undefined} hidden={sheet !== "more"}>
      <p className="sheet-label">Today</p>{links(bySection("today").items.filter((i) => i.href !== "/portal/student"))}
      {saved.length > 0 && <><p className="sheet-label">Saved views</p>{saved.slice(0, 4).map((v) => <Link key={v.href} className="menu-link" href={v.href}><Icon name="layers"/><span className="ml-label">{v.name}</span></Link>)}</>}
      <p className="sheet-label">Campus</p>{links(bySection("campus").items)}
      <p className="sheet-label">You</p>
      <Link className="menu-link" href="/portal/student/profile"><Icon name="person"/><span className="ml-label">My profile</span></Link>
      <Link className="menu-link" href="/portal/student/morph/evaluation"><Icon name="spark"/><span className="ml-label">How Morph is measured</span><span className="ml-note">Accuracy on held-out requests</span></Link>
      <div className="sheet-display"><DisplayToggles display={display}/></div>
      <SignOutButton className="sign-out"/>
      {demoLabel && <p className="demo-date">{demoLabel}</p>}
    </div>
    <nav className="island" aria-label="Quick navigation">
      <Link href="/portal/student" aria-current={path === "/portal/student" ? "page" : undefined}><Icon name="home"/>Today</Link>
      <button type="button" aria-expanded={sheet === "study"} data-current={current === "study" || current === "exams" || undefined} onClick={() => setSheet(sheet === "study" ? null : "study")}><Icon name="book"/>Study</button>
      <button type="button" className="island-ask" aria-expanded={sheet === "ask"} onClick={() => setSheet(sheet === "ask" ? null : "ask")}><Icon name="spark"/>Ask</button>
      <button type="button" aria-expanded={sheet === "life"} data-current={current === "life" || undefined} onClick={() => setSheet(sheet === "life" ? null : "life")}><Icon name="wallet"/>Life</button>
      <button type="button" aria-expanded={sheet === "more"} data-current={current === "campus" || undefined} onClick={() => setSheet(sheet === "more" ? null : "more")}><Icon name="menu"/>More</button>
    </nav>
  </div>;
}
