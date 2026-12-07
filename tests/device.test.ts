import { describe, expect, it } from "vitest";
import { deviceFrom } from "../src/morph/device";

const h = (values: Record<string, string>) => new Headers(values);
const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1";
const pixel = "Mozilla/5.0 (Linux; Android 11; Pixel 5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36";
const tab = "Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";
const desk = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";

describe("first-visit device guess (P-100)", () => {
  it("a phone's first visit, with no cookie yet, is a phone", () => {
    expect(deviceFrom(undefined, h({ "user-agent": iphone }))).toBe("mobile");
    expect(deviceFrom(undefined, h({ "user-agent": pixel }))).toBe("mobile");
    expect(deviceFrom(undefined, h({ "user-agent": desk, "sec-ch-ua-mobile": "?1" }))).toBe("mobile");
  });
  it("tablets and desktops are recognised, and a desktop is the default", () => {
    expect(deviceFrom(undefined, h({ "user-agent": tab }))).toBe("tablet");
    expect(deviceFrom(undefined, h({ "user-agent": desk, "sec-ch-ua-mobile": "?0" }))).toBe("desktop");
    expect(deviceFrom(undefined, h({}))).toBe("desktop");
  });
  it("the measured cookie wins; an unknown cookie value is ignored", () => {
    expect(deviceFrom("desktop", h({ "user-agent": iphone }))).toBe("desktop");
    expect(deviceFrom("watch", h({ "user-agent": iphone }))).toBe("mobile");
  });
});
