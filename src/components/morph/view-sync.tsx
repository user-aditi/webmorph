"use client";
import { useEffect } from "react";
import { setCurrentView } from "../../morph/current-view";
/** Publishes the slots on screen so the global command bar can send follow-ups relative to them. */
export function ViewSync({ encoded }: { encoded: string | null }) {
  useEffect(() => { setCurrentView(encoded); return () => setCurrentView(null); }, [encoded]);
  return null;
}
