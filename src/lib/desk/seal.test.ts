import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { seal, unseal } from "./seal";
import { domainOf, isDomain, isPrivateAddress } from "./screenshot";

describe("seal", () => {
  beforeEach(() => vi.stubEnv("CALENDAR_FEED_SECRET", "a".repeat(40)));
  afterEach(() => vi.unstubAllEnvs());

  it("opens what it sealed, and never stores the text itself", () => {
    const box = seal("app-password");
    expect(box).not.toContain("app-password");
    expect(unseal(box)).toBe("app-password");
    expect(seal("app-password")).not.toBe(box);
  });

  it("opens nothing that was altered, or sealed with another secret", () => {
    const box = seal("app-password");
    const [v, iv, tag] = box.split(".");
    expect(unseal([v, iv, tag, Buffer.from("other").toString("base64")].join("."))).toBe("");
    vi.stubEnv("CALENDAR_FEED_SECRET", "b".repeat(40));
    expect(unseal(box)).toBe("");
    expect(unseal(undefined)).toBe("");
  });
});

describe("which sites may be photographed", () => {
  it("takes the hostname out of whatever was typed", () => {
    expect(domainOf(" HTTPS://Www.Acme.co.za/about?x=1 ")).toBe("www.acme.co.za");
  });

  it("refuses addresses, ports and local names", () => {
    expect(isDomain("acme.co.za")).toBe(true);
    for (const d of ["127.0.0.1", "localhost", "printer.local", "acme.co.za:8080", "user@acme.co.za"]) {
      expect(isDomain(d)).toBe(false);
    }
  });

  it("knows private addresses", () => {
    for (const ip of ["10.1.2.3", "172.16.0.1", "192.168.0.1", "169.254.169.254", "::1", "fd00::1"]) {
      expect(isPrivateAddress(ip)).toBe(true);
    }
    for (const ip of ["8.8.8.8", "172.32.0.1", "2606:4700::1"]) expect(isPrivateAddress(ip)).toBe(false);
  });
});
