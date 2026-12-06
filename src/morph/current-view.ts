"use client";
import { useSyncExternalStore } from "react";

// The slots behind the composed view currently on screen. The top bar uses it to notice that the
// page changed (and clear itself); follow-ups go through the page's own refine box. Browser memory only.
let current: string | null = null;
const listeners = new Set<() => void>();
export function setCurrentView(encoded: string | null) { if (current === encoded) return; current = encoded; listeners.forEach((l) => l()); }
export function useCurrentView() {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => current, () => null);
}
