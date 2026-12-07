import { SlowLogo } from "./system-screen";

// A student page while it loads (docs/34 phase 4): the page's usual blocks as one slow shimmer, a heading, a figure
// strip and two columns. It fills the screen so the footer never moves when the page arrives; the logo orbits only
// after a second. Used by each page folder's loading.tsx, never above a page that can answer "not found": a streamed
// response has already sent 200.
export function PageLoading() {
  return <div className="page-skeleton" aria-busy="true" aria-label="Loading the page">
    <SlowLogo/>
    <div className="skeleton" style={{ height: 14, width: 160 }}/>
    <div className="skeleton" style={{ height: 44, width: "min(460px, 80%)" }}/>
    <div className="page-skeleton-row">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 84 }}/>)}</div>
    <div className="page-skeleton-cols"><div className="skeleton" style={{ height: 320 }}/><div className="skeleton" style={{ height: 220 }}/></div>
  </div>;
}
