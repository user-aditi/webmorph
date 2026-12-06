import { describe, expect, it } from "vitest";
import { displayAttributes, displayFromCookie, displayToCookie, newerDisplay, plainDisplay } from "../src/morph/display";

describe("remembered display profile", () => {
  it("round-trips every combination through the cookie", () => {
    for (const large of [false, true]) for (const contrast of [false, true]) for (const calm of [false, true]) {
      const d = { large, contrast, calm };
      expect(displayFromCookie(displayToCookie(d))).toEqual(d);
    }
  });
  it("treats a missing or unknown cookie as the plain display", () => {
    expect(displayFromCookie(undefined)).toEqual(plainDisplay);
    expect(displayFromCookie("huge,<script>")).toEqual(plainDisplay);
  });
  it("keeps when they were changed, and prefers the newer copy", () => {
    const cookie = { large: true, contrast: false, calm: false, at: 2000 };
    expect(displayFromCookie(displayToCookie(cookie))).toEqual(cookie);
    const account = { large: false, contrast: false, calm: false, at: 1000 };
    expect(newerDisplay(account, cookie)).toBe(cookie);
    expect(newerDisplay(account, null)).toBe(account);
    expect(newerDisplay(null, null)).toEqual(plainDisplay);
  });
  it("sets only the attributes that are on", () => {
    expect(displayAttributes({ large: true, contrast: false, calm: true })).toEqual({ "data-text": "large", "data-contrast": undefined, "data-motion": "reduce" });
  });
});
