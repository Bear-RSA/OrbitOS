import { describe, expect, it } from "vitest";

import { OUTFIT_COLLECTIONS, OUTFITS, isOutfitId, outfitById } from "./outfits";

describe("the avatar wardrobe", () => {
  it("numbers the forty outfits 1 to 40, as on the wardrobe sheets", () => {
    expect(OUTFITS.map((o) => o.id)).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
    expect(new Set(OUTFITS.map((o) => o.name)).size).toBe(40);
  });

  it("files every outfit in a known collection, and fills every collection", () => {
    for (const o of OUTFITS) expect(OUTFIT_COLLECTIONS).toContain(o.collection);
    for (const c of OUTFIT_COLLECTIONS) expect(OUTFITS.some((o) => o.collection === c)).toBe(true);
  });

  it("gives every colour as #rrggbb", () => {
    const colours = (v: unknown): string[] =>
      typeof v === "string" && v.startsWith("#") ? [v] : Array.isArray(v) ? v.flatMap(colours) : v && typeof v === "object" ? Object.values(v).flatMap(colours) : [];
    for (const o of OUTFITS) for (const c of colours(o)) expect(c).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("knows its own ids", () => {
    expect(isOutfitId(36)).toBe(true);
    expect(isOutfitId(0)).toBe(false);
    expect(isOutfitId("3")).toBe(false);
    expect(outfitById(38).name).toBe("Beaded Occasion Dress");
  });
});
