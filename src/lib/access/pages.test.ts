import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ACCESS_PRESETS,
  BASIC_ACCESS,
  canOpenPage,
  describeAccess,
  pageForPath,
  PAGE_KEYS,
  pagesOf,
  parseAccessGrant,
} from "./pages";

describe("canOpenPage", () => {
  it("leaves everything open for people nobody has set access for", () => {
    expect(pagesOf({ role: "MEMBER" })).toEqual(PAGE_KEYS);
    expect(pagesOf({ role: "MEMBER", pageAccess: null })).toEqual(PAGE_KEYS);
  });

  it("opens only the ticked pages once it is set", () => {
    const sales = { role: "MEMBER", pageAccess: ["desk", "calendar"] };
    expect(pagesOf(sales)).toEqual(["desk", "calendar"]);
    expect(canOpenPage(sales, "vault")).toBe(false);
  });

  it("treats an empty list as nothing, not as everything", () => {
    expect(pagesOf({ role: "MEMBER", pageAccess: [] })).toEqual([]);
  });

  it("closes everything on a value it doesn't recognise", () => {
    expect(pagesOf({ role: "MEMBER", pageAccess: "desk" })).toEqual([]);
  });

  it("never narrows an Owner, but does narrow every other rank", () => {
    expect(pagesOf({ role: "owner", pageAccess: [] })).toEqual(PAGE_KEYS);
    expect(pagesOf({ role: "EXECUTIVE", pageAccess: [] })).toEqual([]);
  });

  it("refuses when there is no person", () => {
    expect(canOpenPage(null, "projects")).toBe(false);
  });
});

describe("pageForPath", () => {
  it("covers a page and everything under it", () => {
    expect(pageForPath("/projects")).toBe("projects");
    expect(pageForPath("/projects/abc")).toBe("projects");
    expect(pageForPath("/vault/reset-passcode")).toBe("vault");
    expect(pageForPath("/transcripts")).toBe("messages");
    // The virtual office shows the team, so whoever can't open Teams can't open it.
    expect(pageForPath("/office")).toBe("teams");
  });

  it("leaves the dashboard, settings and lookalikes alone", () => {
    for (const path of ["/", "/dashboard", "/settings", "/profile", "/admin", "/deskside", "/call/x"]) {
      expect(pageForPath(path)).toBeNull();
    }
  });
});

describe("parseAccessGrant", () => {
  it("keeps the desk page and the desk level in step", () => {
    expect(parseAccessGrant({ pages: ["desk"], desk: "none" }, true)).toEqual({ pages: [], desk: "none" });
    expect(parseAccessGrant({ pages: ["vault"], desk: "admin" }, true)).toEqual({ pages: ["desk", "vault"], desk: "admin" });
  });

  it("never gives the desk outside its workspace", () => {
    expect(parseAccessGrant({ pages: ["desk", "vault"], desk: "admin" }, false)).toEqual({ pages: ["vault"], desk: "none" });
  });

  it("refuses anything that isn't a grant", () => {
    for (const bad of [null, "x", {}, { pages: ["billing"], desk: "none" }, { pages: [], desk: "owner" }, { pages: "desk", desk: "none" }]) {
      expect(parseAccessGrant(bad, true)).toBeNull();
    }
  });

  it("accepts every preset unchanged", () => {
    for (const grant of [...ACCESS_PRESETS.map((p) => p.grant), BASIC_ACCESS]) {
      expect(parseAccessGrant(grant, true)).toEqual(grant);
    }
  });
});

describe("describeAccess", () => {
  it("says what someone has", () => {
    expect(describeAccess({ pages: [], desk: "none" }, true)).toBe("Dashboard only");
    expect(describeAccess({ pages: [...PAGE_KEYS], desk: "admin" }, true)).toBe("All pages · desk admin");
    expect(describeAccess({ pages: PAGE_KEYS.filter((p) => p !== "desk"), desk: "none" }, false)).toBe("All pages");
    expect(describeAccess({ pages: ["projects"], desk: "none" }, true)).toBe("Projects");
  });
});

describe("firestore.rules", () => {
  it("only checks page keys that exist", () => {
    const rules = readFileSync("firestore.rules", "utf8");
    const used = [...rules.matchAll(/mayOpen\('([a-z]+)'\)/g)].map((m) => m[1]);
    expect(new Set(used)).toEqual(new Set(["projects", "calendar", "messages", "vault"]));
  });
});
