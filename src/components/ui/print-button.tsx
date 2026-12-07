"use client";
import { Icon } from "./icon";

/** Prints the current page; the print stylesheet keeps only the statement (D3). */
export function PrintButton({ label }: { label: string }) {
  return <button type="button" className="secondary-button" onClick={() => window.print()}><Icon name="document" width={15} height={15}/>{label}</button>;
}
