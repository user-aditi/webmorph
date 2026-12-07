import { getPortalAccess } from "../../services/portal-session";
import { AccessWatcher } from "../../components/portal/portal-controls";
import { AppShell } from "../../components/shell/app-shell";
import { readDisplay, readHistory } from "../../morph/server/memory";
import { cookies } from "next/headers";
import { DISPLAY_COOKIE, displayFromCookie, newerDisplay } from "../../morph/display";
import { aiStatus } from "../../morph/server/ai-status";
import { savedViewsAtStep } from "../../morph/server/saved-at-step";
import { readSnapshot } from "../../morph/server/snapshot";
import { indiaClock, predict, predictContext } from "../../morph/predict";
import { academicNow, academicToday, demoDate } from "../../services/clock";
import { navAlerts, navFigures } from "../../components/shell/figures";

export const metadata = { title: { template: "%s · CampusMorph", default: "CampusMorph · Student portal" } };

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const access = await getPortalAccess();
  if (!access?.active) return <div className="page" style={{ maxWidth: 720 }}><a className="skip-link" href="#main">Skip to content</a><main id="main">{children}</main></div>;
  const [history, ai, snapshot, saved, jar, views] = await Promise.all([readHistory(access.user.id), aiStatus(), readSnapshot(access.active, access.user.id), readDisplay(access.user.id), cookies(), savedViewsAtStep(access.active, access.user.id)]);
  // The account copy follows the student to new devices; this browser's cookie may hold a change the account has not saved yet.
  const cookie = jar.get(DISPLAY_COOKIE)?.value;
  const display = newerDisplay(saved, cookie ? displayFromCookie(cookie) : null);
  // Suggestions for the search popover, each with its reason (same ranking as Home).
  const predicted = predict(predictContext(snapshot), history, indiaClock(academicNow()), 3).map(({ q, intent, reason }) => ({ q, intent, reason }));
  return <>
    <a className="skip-link" href="#main">Skip to content</a>
    <AccessWatcher fingerprint={access.fingerprint}/>
    <AppShell name={access.user.name} userId={access.user.id} recent={history.recent} predicted={predicted} today={academicToday()} demo={demoDate()} display={display} ai={ai} saved={views.flatMap((v) => (v.href ? [{ name: v.name, href: v.href }] : []))} figures={navFigures(snapshot)} alerts={navAlerts(snapshot)}>{children}</AppShell>
  </>;
}
