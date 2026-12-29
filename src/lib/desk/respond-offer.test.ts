import { describe, expect, it, vi } from "vitest";

/* The premium concept sites' quote: the offer saved on the lead is what
   prices the client's ticks, and only the lead's own site may call. */

vi.mock("@/lib/firebase/admin", () => ({ adminDb: {} }));
const { acceptedQuote, corsFor, extrasOf } = await import("./respond");

const offer = {
  extras: [
    { name: "NightSwitch", price: 2500, unit: "month" },
    { name: "AI agent for WhatsApp", price: 4500, unit: "once", monthly: 950 },
    { name: "CRM integration", price: 3500, unit: "once" },
  ],
};
const lead = { price: 14999, host: 999, offer, concept: "https://kondakov-cars-preview.vercel.app" };

describe("acceptedQuote with a premium site's offer", () => {
  it("prices the build and care plan with nothing ticked", () => {
    const q = acceptedQuote(lead, null, []);
    expect(q.once).toBe(14999);
    expect(q.monthly).toBe(999);
    expect(q.picked).toEqual([]);
  });

  it("adds a monthly extra, and a setup extra's running cost, to the right totals", () => {
    const q = acceptedQuote(lead, null, [0, 1]);
    expect(q.once).toBe(14999 + 4500);
    expect(q.monthly).toBe(999 + 2500 + 950);
    expect(q.text).toContain("AI agent for WhatsApp (R4,500 + R950 a month)");
    expect(q.text).toContain("NightSwitch (R2,500 a month)");
  });

  it("ignores ticks that are not in the saved offer, and duplicates", () => {
    const q = acceptedQuote(lead, null, [2, 2, 7, -1, "x"]);
    expect(q.picked.map((x) => x.name)).toEqual(["CRM integration"]);
    expect(q.once).toBe(14999 + 3500);
  });

  it("keeps a desk-generated site on its own extras, not an offer", () => {
    const gen = { gen: { extras: [{ name: "Logo", price: 599, unit: "once" }] }, offer };
    expect(extrasOf(gen).map((x) => x.name)).toEqual(["Logo"]);
  });
});

describe("corsFor", () => {
  it("allows only the lead's own concept origin", () => {
    expect(corsFor("https://kondakov-cars-preview.vercel.app", lead.concept)).toEqual({
      "Access-Control-Allow-Origin": "https://kondakov-cars-preview.vercel.app",
      Vary: "Origin",
    });
  });

  it("refuses any other origin, a missing one and a lead with no site", () => {
    expect(corsFor("https://evil.example", lead.concept)).toEqual({});
    expect(corsFor("https://mutual-motors-preview.vercel.app", lead.concept)).toEqual({});
    expect(corsFor(null, lead.concept)).toEqual({});
    expect(corsFor("https://kondakov-cars-preview.vercel.app", undefined)).toEqual({});
    expect(corsFor("http://kondakov-cars-preview.vercel.app", "http://kondakov-cars-preview.vercel.app")).toEqual({});
  });
});
