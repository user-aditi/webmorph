import type { Device } from "./compose";

const devices: readonly Device[] = ["desktop", "tablet", "mobile"];

/**
 * The server's first guess at the device, before the browser has measured anything (P-100). The `cm-device` cookie,
 * set by the shell from the real window width, wins. On a first visit there is no cookie yet, so the guess comes
 * from the request: the `Sec-CH-UA-Mobile` hint Chromium browsers send, then the user agent. The page still
 * measures its width after loading (StepDeck); this only makes the first render match on most phones.
 */
export function deviceFrom(cookie: string | undefined, headers: Pick<Headers, "get">): Device {
  if (cookie && (devices as string[]).includes(cookie)) return cookie as Device;
  const ua = headers.get("user-agent") ?? "";
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return "tablet";
  if (headers.get("sec-ch-ua-mobile") === "?1" || /Mobi|iPhone|iPod|Android/i.test(ua)) return "mobile";
  return "desktop";
}
