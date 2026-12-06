import type { Metadata, Viewport } from "next";
import { Fraunces, Geist, Geist_Mono } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";
import { DISPLAY_COOKIE, displayAttributes, displayFromCookie } from "../morph/display";

const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", axes: ["opsz", "SOFT"], display: "swap" });
const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });

export const metadata: Metadata = {
  title: "CampusMorph · Student portal",
  description: "A student workspace that reshapes itself around what you are trying to do. Demonstration university with sample records.",
};
export const viewport: Viewport = { themeColor: "#f3efe7", colorScheme: "light" };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Remembered display settings apply from the first paint on every page (W-062).
  const display = displayFromCookie((await cookies()).get(DISPLAY_COOKIE)?.value);
  return <html lang="en" className={`${fraunces.variable} ${geist.variable} ${mono.variable}`} {...displayAttributes(display)}><body>{children}</body></html>;
}
