import { describe, expect, it } from "vitest";

import { defaultLookFor, lookKey, lookOf, parseAvatarLook } from "./avatar";
import { OUTFITS } from "./outfits";

describe("office avatars", () => {
  it("gives the same default look to the same uid every time", () => {
    expect(defaultLookFor("uid-1")).toEqual(defaultLookFor("uid-1"));
    const keys = new Set(["a", "b", "c", "d", "e", "f"].map((u) => lookKey(defaultLookFor(u))));
    expect(keys.size).toBeGreaterThan(1);
  });

  it("accepts a look made from the palettes", () => {
    const look = { skin: "#BC7753", hair: "#35242b", outfit: 7, style: 2, glasses: true };
    expect(parseAvatarLook(look)).toEqual({ ok: true, look: { ...look, skin: "#bc7753" } });
  });

  it("refuses colours from outside the palettes, unknown hairstyles and outfits", () => {
    expect(parseAvatarLook({ skin: "#bc7753", hair: "#35242b", outfit: 41, style: 0, glasses: false }).ok).toBe(false);
    expect(parseAvatarLook({ skin: "#bc7753", hair: "#35242b", shirt: "#8556fa", style: 0, glasses: false }).ok).toBe(false);
    expect(parseAvatarLook({ skin: "#000000", hair: "#35242b", outfit: 7, style: 0, glasses: false }).ok).toBe(false);
    expect(parseAvatarLook({ skin: "#bc7753", hair: "#35242b", outfit: 7, style: 9, glasses: false }).ok).toBe(false);
    expect(parseAvatarLook({ skin: "#bc7753", hair: "#35242b", outfit: 7, style: 0 }).ok).toBe(false);
  });

  it("reads a malformed stored look as the uid's default", () => {
    expect(lookOf("x", { skin: "red" })).toEqual(defaultLookFor("x"));
    expect(lookOf("x", undefined)).toEqual(defaultLookFor("x"));
  });

  it("dresses everyone in one of the everyday essentials by default", () => {
    for (const uid of Array.from({ length: 200 }, (_, i) => `uid-${i}`)) {
      expect(OUTFITS.find((o) => o.id === defaultLookFor(uid).outfit)?.collection).toBe("Essentials");
    }
  });
});
