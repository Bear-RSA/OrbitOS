import { isOutfitId, OUTFITS } from "./outfits";

/* ------------------------------------------------------------------ */
/*  Office avatars                                                     */
/*                                                                     */
/*  How a person looks in the virtual office: skin, hair, hairstyle,   */
/*  glasses, and an outfit from the wardrobe (`lib/office/outfits`).   */
/*  Kept on their own user document as `officeAvatar`, so everyone in  */
/*  the workspace sees the same person, and written only by            */
/*  `saveOfficeAvatarAction` for the caller themselves.                */
/*                                                                     */
/*  Someone who never chose a look still gets one: `lookOf` falls back */
/*  to a look picked from their uid, so it is stable from visit to     */
/*  visit and different from their neighbours'. Pure.                  */
/* ------------------------------------------------------------------ */

export const SKIN_TONES = ["#5a3025", "#894735", "#bc7753", "#e3a06e", "#f1bc98", "#ffd9bd"] as const;
export const HAIR_COLOURS = ["#201c24", "#35242b", "#97472f", "#eabe74", "#d6ced6", "#a264cf"] as const;
export const HAIRSTYLES = ["Short", "Swept", "Curls", "Bun"] as const;

export interface AvatarLook {
  skin: string;
  hair: string;
  /** An outfit id from `OUTFITS`. */
  outfit: number;
  /** An index into HAIRSTYLES. */
  style: number;
  glasses: boolean;
}

const HEX = /^#[0-9a-f]{6}$/i;

/** A small, stable hash of a string, for picking defaults. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Defaults come from the everyday essentials; attire with meaning is chosen, never handed out. */
const DEFAULT_OUTFITS = OUTFITS.filter((o) => o.collection === "Essentials");

/** The look someone gets before they choose one: the same every time for the same uid. */
export function defaultLookFor(uid: string): AvatarLook {
  const h = hash(uid);
  return {
    skin: SKIN_TONES[h % SKIN_TONES.length],
    hair: HAIR_COLOURS[(h >>> 4) % HAIR_COLOURS.length],
    outfit: DEFAULT_OUTFITS[(h >>> 8) % DEFAULT_OUTFITS.length].id,
    style: (h >>> 12) % HAIRSTYLES.length,
    glasses: (h >>> 16) % 4 === 0,
  };
}

/**
 * A look sent to be saved, checked whole. Colours must come from the
 * palettes, so a stored look can never be something the editor can't show.
 */
export function parseAvatarLook(input: unknown): { ok: true; look: AvatarLook } | { ok: false; error: string } {
  if (!input || typeof input !== "object") return { ok: false, error: "Nothing to save." };
  const v = input as Record<string, unknown>;
  const pick = (x: unknown, from: readonly string[]) =>
    typeof x === "string" && HEX.test(x) && from.includes(x.toLowerCase()) ? x.toLowerCase() : null;
  const skin = pick(v.skin, SKIN_TONES);
  const hair = pick(v.hair, HAIR_COLOURS);
  if (!skin || !hair) return { ok: false, error: "Pick colours from the palettes." };
  if (!isOutfitId(v.outfit)) return { ok: false, error: "Pick an outfit from the wardrobe." };
  if (typeof v.style !== "number" || !Number.isInteger(v.style) || v.style < 0 || v.style >= HAIRSTYLES.length) {
    return { ok: false, error: "Pick one of the hairstyles." };
  }
  if (typeof v.glasses !== "boolean") return { ok: false, error: "Say whether to wear glasses." };
  return { ok: true, look: { skin, hair, outfit: v.outfit, style: v.style, glasses: v.glasses } };
}

/** The look as stored, or the uid's default when there is none or it is malformed. For reading. */
export function lookOf(uid: string, stored: unknown): AvatarLook {
  const parsed = parseAvatarLook(stored);
  return parsed.ok ? parsed.look : defaultLookFor(uid);
}

/** A key that changes whenever the look does, to know when to rebuild a figure. */
export function lookKey(look: AvatarLook): string {
  return `${look.skin}${look.hair}${look.outfit}-${look.style}${look.glasses ? 1 : 0}`;
}
