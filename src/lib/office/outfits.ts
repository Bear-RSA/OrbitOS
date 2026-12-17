/* ------------------------------------------------------------------ */
/*  The avatar wardrobe                                                */
/*                                                                     */
/*  The forty outfits a person can wear in the virtual office, from    */
/*  the OrbitOS wardrobe sheets: the essentials (1–20), streetwear,    */
/*  smart casual and old money (21–35), and Zulu attire (36–40).       */
/*                                                                     */
/*  Each is a recipe the 3D figure is built from, not a picture: what  */
/*  colour the body and sleeves are, what shows at the chest, what is  */
/*  worn below, the shoes, and any finishing pieces — a tie, stripes,  */
/*  beadwork, an isicholo. The ids are the numbers on the sheets and   */
/*  are what a saved avatar stores, so never renumber them. Pure.      */
/* ------------------------------------------------------------------ */

export type OutfitCollection = "Essentials" | "Streetwear" | "Smart casual" | "Old money" | "Zulu attire";

export const OUTFIT_COLLECTIONS: readonly OutfitCollection[] = ["Essentials", "Streetwear", "Smart casual", "Old money", "Zulu attire"];

/** What is worn below the waist. Skirts, dresses and gowns show the legs' skin below the hem; a gown reaches the floor. */
export type OutfitCut = "trousers" | "skirt" | "midi" | "gown";

export type OutfitHat = "isicholo" | "beanie" | "fur" | "headband";

export interface Outfit {
  id: number;
  name: string;
  collection: OutfitCollection;
  /** The body: a jacket, sweater, vest or dress. */
  top: string;
  /** The arms; the top's colour when absent. A vest shows the shirt's sleeves. */
  sleeves?: string;
  /** What shows down the chest of an open jacket or vest. */
  inner?: string;
  /** Below the waist. */
  bottom: string;
  cut: OutfitCut;
  shoes: string;
  /** No top at all: the body is skin. */
  bare?: boolean;
  tie?: string;
  /** Horizontal bands across the body. */
  stripes?: string;
  /** Bands at the cuffs and hem: a tracksuit's or a jacket's contrast trim. */
  trim?: string;
  belt?: string;
  /** A small mark on the chest. */
  logo?: string;
  scarf?: string;
  /** A sweater knotted over the shoulders. */
  shoulders?: string;
  /** A beaded collar: its two colours. */
  beads?: [string, string];
  /** A beaded band at the waist. */
  beadBelt?: [string, string];
  /** Beaded bands at the wrists. */
  cuffs?: [string, string];
  hat?: { kind: OutfitHat; colour: string; band?: string };
}

const BLACK = "#1d1d22";
const WHITE = "#f4f4f2";
const BROWN = "#5a3b26";

export const OUTFITS: readonly Outfit[] = [
  /* ---------- the essentials ---------- */
  { id: 1, name: "Navy Suit", collection: "Essentials", top: "#1f2b4f", inner: WHITE, bottom: "#1c2645", cut: "trousers", shoes: BLACK },
  { id: 2, name: "Sand Blazer", collection: "Essentials", top: "#cdb38c", inner: "#f3efe6", bottom: BLACK, cut: "trousers", shoes: BLACK },
  { id: 3, name: "Plum Skirt Suit", collection: "Essentials", top: "#5b2350", inner: "#f1e9ef", bottom: "#5b2350", cut: "skirt", shoes: BLACK },
  { id: 4, name: "Emerald Wrap Dress", collection: "Essentials", top: "#1d5a45", bottom: "#1d5a45", cut: "midi", shoes: BLACK, belt: "#174a39" },
  { id: 5, name: "Charcoal Waistcoat", collection: "Essentials", top: "#3a3a40", sleeves: WHITE, inner: WHITE, bottom: "#2e2e34", cut: "trousers", shoes: BLACK, tie: "#6b3fa0" },
  { id: 6, name: "Cream Cardigan", collection: "Essentials", top: "#efe4cf", inner: WHITE, bottom: "#5a6b3c", cut: "trousers", shoes: BROWN },
  { id: 7, name: "Blue Button-Down", collection: "Essentials", top: "#a9c4ea", bottom: "#c9b28a", cut: "trousers", shoes: BROWN, belt: "#4a3426" },
  { id: 8, name: "Camel Turtleneck", collection: "Essentials", top: "#b9772e", bottom: "#1d2a48", cut: "trousers", shoes: BLACK },
  { id: 9, name: "Breton Top", collection: "Essentials", top: WHITE, stripes: "#1d2a48", bottom: "#1d2a48", cut: "trousers", shoes: WHITE, belt: "#4a3426" },
  { id: 10, name: "Teal Overshirt", collection: "Essentials", top: "#1f6f6f", inner: WHITE, bottom: "#22304f", cut: "trousers", shoes: WHITE },
  { id: 11, name: "Purple Hoodie", collection: "Essentials", top: "#5b2fa0", bottom: BLACK, cut: "trousers", shoes: "#c9b3f2" },
  { id: 12, name: "Rust Bomber", collection: "Essentials", top: "#a94a22", inner: "#222226", bottom: BLACK, cut: "trousers", shoes: BLACK },
  { id: 13, name: "Denim Jacket", collection: "Essentials", top: "#3f5f8f", inner: "#f2c230", bottom: "#22304f", cut: "trousers", shoes: WHITE },
  { id: 14, name: "Utility Jumpsuit", collection: "Essentials", top: "#67764a", bottom: "#67764a", cut: "trousers", shoes: BROWN, belt: "#4a3426" },
  { id: 15, name: "Orbit Tee", collection: "Essentials", top: "#1a1a1f", logo: "#a78bfa", bottom: "#8fa8cf", cut: "trousers", shoes: WHITE },
  { id: 16, name: "Coral Knit Polo", collection: "Essentials", top: "#e8735a", bottom: "#efe7d6", cut: "trousers", shoes: WHITE, belt: "#6b4426" },
  { id: 17, name: "Aubergine Long Vest", collection: "Essentials", top: "#4a2238", sleeves: WHITE, inner: WHITE, bottom: BLACK, cut: "trousers", shoes: BLACK },
  { id: 18, name: "Pink Sweater", collection: "Essentials", top: "#e79ab8", trim: WHITE, bottom: "#2a2a35", cut: "skirt", shoes: BLACK },
  { id: 19, name: "Lilac Tracksuit", collection: "Essentials", top: "#b79cf0", trim: WHITE, bottom: "#b79cf0", cut: "trousers", shoes: WHITE },
  { id: 20, name: "Quilted Vest", collection: "Essentials", top: "#1f2a4d", sleeves: WHITE, inner: WHITE, bottom: "#b08a5a", cut: "trousers", shoes: BROWN },

  /* ---------- streetwear ---------- */
  { id: 21, name: "Varsity Jacket", collection: "Streetwear", top: "#1d1d24", sleeves: "#f1e8d8", inner: "#a01f2e", trim: "#a01f2e", bottom: "#6b6b72", cut: "trousers", shoes: "#b0202e" },
  { id: 22, name: "Techwear", collection: "Streetwear", top: "#2e2e33", trim: "#45454c", bottom: "#26262b", cut: "trousers", shoes: "#3a3a40" },
  { id: 23, name: "Skate Layers", collection: "Streetwear", top: "#2d3bb0", sleeves: WHITE, logo: WHITE, bottom: BLACK, cut: "trousers", shoes: BLACK, hat: { kind: "beanie", colour: "#2a2a2e" } },
  { id: 24, name: "Racing Jacket", collection: "Streetwear", top: "#8d1f2a", trim: WHITE, bottom: "#3b3b40", cut: "trousers", shoes: "#5a5a60" },
  { id: 25, name: "Colourblock Puffer", collection: "Streetwear", top: "#a78bea", trim: "#a9e8c8", bottom: "#b9b9c0", cut: "trousers", shoes: "#c9b3f2" },

  /* ---------- smart casual ---------- */
  { id: 26, name: "Suede Jacket", collection: "Smart casual", top: "#6b4426", inner: "#efe6d6", bottom: "#22304f", cut: "trousers", shoes: BROWN },
  { id: 27, name: "Satin Midi", collection: "Smart casual", top: "#1d1d24", bottom: "#e8d6b5", cut: "midi", shoes: "#6b1f2a" },
  { id: 28, name: "Chore Jacket", collection: "Smart casual", top: "#535a6b", inner: "#f0c6cf", bottom: "#c9b28a", cut: "trousers", shoes: WHITE },
  { id: 29, name: "Wide-Leg Tailoring", collection: "Smart casual", top: "#5b6b4a", sleeves: "#f1e9dc", inner: "#f1e9dc", bottom: "#5b6b4a", cut: "trousers", shoes: "#8a6a4a" },
  { id: 30, name: "Knit Blazer", collection: "Smart casual", top: "#1f2a4d", inner: WHITE, bottom: "#6f7d4f", cut: "trousers", shoes: BROWN },

  /* ---------- old money ---------- */
  { id: 31, name: "Yacht Club", collection: "Old money", top: "#a9c4ea", shoulders: "#efe4cf", bottom: "#f1ece2", cut: "trousers", shoes: "#6b4426", belt: "#4a3426" },
  { id: 32, name: "Estate Tweed", collection: "Old money", top: "#e6d8bd", trim: BLACK, bottom: "#e6d8bd", cut: "skirt", shoes: "#efe6d6", hat: { kind: "headband", colour: "#f2efe8" } },
  { id: 33, name: "Country Club", collection: "Old money", top: "#1f5a3c", trim: "#efe4cf", inner: "#efe4cf", bottom: "#f3efe6", cut: "trousers", shoes: "#6b1f2a" },
  { id: 34, name: "Linen Weekend", collection: "Old money", top: "#b6cdef", scarf: "#a77c4f", bottom: "#efe4cf", cut: "trousers", shoes: "#8a6a4a", belt: "#4a3426" },
  { id: 35, name: "Heritage Coat", collection: "Old money", top: "#b98a55", inner: "#5a2033", bottom: "#3a3a40", cut: "trousers", shoes: "#3a2a20" },

  /* ---------- Zulu attire ---------- */
  {
    id: 36,
    name: "Isicholo & Isidwaba",
    collection: "Zulu attire",
    top: "#2d2a2a",
    bottom: "#2d2a2a",
    cut: "midi",
    shoes: "#6b4426",
    beads: ["#b8332a", "#f4efe6"],
    beadBelt: ["#b8332a", "#f4efe6"],
    hat: { kind: "isicholo", colour: "#a8392c", band: "#f4efe6" },
  },
  {
    id: 37,
    name: "Isinene & Ibheshu",
    collection: "Zulu attire",
    top: "#8a5a32",
    bare: true,
    bottom: "#d7b88a",
    cut: "skirt",
    shoes: "#6b4426",
    beads: ["#2a4aa8", "#c8312a"],
    cuffs: ["#2a4aa8", "#f4efe6"],
    hat: { kind: "fur", colour: "#8a5a32" },
  },
  {
    id: 38,
    name: "Beaded Occasion Dress",
    collection: "Zulu attire",
    top: "#efe6d6",
    bottom: "#efe6d6",
    cut: "midi",
    shoes: "#4a3426",
    beads: ["#d4543a", "#2a4aa8"],
    beadBelt: ["#2a4aa8", "#d4543a"],
  },
  { id: 39, name: "Heritage Shirt", collection: "Zulu attire", top: "#1f2a4d", inner: "#b8332a", bottom: "#e6dccb", cut: "trousers", shoes: "#4a3426", beads: ["#b8332a", "#f4efe6"] },
  {
    id: 40,
    name: "Beaded Evening Look",
    collection: "Zulu attire",
    top: "#1f5a66",
    bottom: "#1f5a66",
    cut: "gown",
    shoes: "#c9a27a",
    beads: ["#d9a441", "#f4efe6"],
    cuffs: ["#d9a441", "#f4efe6"],
  },
];

const BY_ID = new Map(OUTFITS.map((o) => [o.id, o]));

export const isOutfitId = (v: unknown): v is number => typeof v === "number" && BY_ID.has(v);

/** The outfit with this id, or the first one. */
export function outfitById(id: number): Outfit {
  return BY_ID.get(id) ?? OUTFITS[0];
}
