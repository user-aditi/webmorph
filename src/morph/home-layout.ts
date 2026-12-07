import type { HomeWidget } from "./home-rearrange";

/**
 * The student's own Home arrangement (W-098): card order, pinned and hidden cards, and the board's view. Stored with
 * the account in Redis; the server renders it, so Home never jumps after loading. Pure functions only.
 */
export type HomeCard = HomeWidget | "saved";
export const homeCards: HomeCard[] = ["attendance", "exam", "cgpa", "fees", "today", "tasks", "calendar", "notices", "saved", "requests"];
export type HomeView = "mosaic" | "columns" | "wide" | "list";
export const homeViews: { id: HomeView; label: string; hint: string }[] = [
  { id: "mosaic", label: "Mosaic", hint: "Figures in a row, sections in pairs" },
  { id: "columns", label: "Two columns", hint: "Everything in two even columns" },
  { id: "wide", label: "Three columns", hint: "More on screen at once" },
  { id: "list", label: "Focus", hint: "One column, one thing at a time" },
];
export type HomeLayout = { order: HomeCard[]; pinned: HomeCard[]; hidden: HomeCard[]; view: HomeView };
export const defaultHomeLayout: HomeLayout = { order: [...homeCards], pinned: [], hidden: [], view: "mosaic" };

const isCard = (v: unknown): v is HomeCard => typeof v === "string" && (homeCards as string[]).includes(v);
const cards = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter(isCard))] : []);

/** Accepts anything (stored JSON, form input) and returns a complete, valid layout. */
export function normalizeHomeLayout(raw: unknown): HomeLayout {
  const v = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const order = cards(v.order);
  for (const c of homeCards) if (!order.includes(c)) order.push(c); // cards added later go to the end
  const view = homeViews.some((x) => x.id === v.view) ? (v.view as HomeView) : "mosaic";
  return { order, pinned: cards(v.pinned), hidden: cards(v.hidden).filter((c) => !cards(v.pinned).includes(c)), view };
}

/** The cards to show, in order: pinned first (in the order pinned), then the rest; hidden cards are left out. */
export function arrangeHome(layout: HomeLayout, available: HomeCard[]): HomeCard[] {
  const have = (c: HomeCard) => available.includes(c) && !layout.hidden.includes(c);
  return [...layout.pinned.filter(have), ...layout.order.filter((c) => have(c) && !layout.pinned.includes(c))];
}

/**
 * While the student types (with "Rearrange Home as I type" on): pinned cards stay first, the cards the request
 * needs come next in the order its steps need them, then everything else. A hidden card the request needs is
 * brought back for the preview.
 */
export function previewHome(layout: HomeLayout, available: HomeCard[], wanted: HomeCard[]): HomeCard[] {
  const shown = arrangeHome(layout, available);
  const pinned = shown.filter((c) => layout.pinned.includes(c));
  const need = wanted.filter((c) => available.includes(c) && !pinned.includes(c));
  return [...pinned, ...need, ...shown.filter((c) => !pinned.includes(c) && !need.includes(c))];
}

export type HomeEdit = { action: "up" | "down" | "pin" | "unpin" | "hide" | "show"; card: HomeCard } | { action: "view"; view: HomeView } | { action: "reset" };

/** One change from the card controls. Moves act on the cards as shown, so a move is never a no-op over hidden ones. */
export function editHome(layout: HomeLayout, available: HomeCard[], edit: HomeEdit): HomeLayout {
  if (edit.action === "reset") return { ...defaultHomeLayout, order: [...homeCards] };
  if (edit.action === "view") return { ...layout, view: edit.view };
  const { card } = edit;
  if (edit.action === "hide") return { ...layout, hidden: [...new Set([...layout.hidden, card])], pinned: layout.pinned.filter((c) => c !== card) };
  if (edit.action === "show") return { ...layout, hidden: layout.hidden.filter((c) => c !== card) };
  if (edit.action === "pin") return { ...layout, pinned: [...layout.pinned.filter((c) => c !== card), card], hidden: layout.hidden.filter((c) => c !== card) };
  if (edit.action === "unpin") return { ...layout, pinned: layout.pinned.filter((c) => c !== card) };
  // up / down: swap with the neighbour in the same band (pinned or not) as shown on screen.
  const shown = arrangeHome(layout, available);
  const band = shown.filter((c) => layout.pinned.includes(c) === layout.pinned.includes(card));
  const i = band.indexOf(card), j = edit.action === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= band.length) return layout;
  const other = band[j];
  const swap = (list: HomeCard[]) => list.map((c) => (c === card ? other : c === other ? card : c));
  return layout.pinned.includes(card) ? { ...layout, pinned: swap(layout.pinned) } : { ...layout, order: swap(layout.order) };
}
