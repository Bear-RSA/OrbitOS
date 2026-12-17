/* ------------------------------------------------------------------ */
/*  Office themes and each business's branding                         */
/*                                                                     */
/*  Four looks for the virtual office, and the few things a business   */
/*  sets to make it theirs. Stored on the workspace as                 */
/*  `organizations/{orgId}.office`, written only by                    */
/*  `saveOfficeSettingsAction` (Owners), read by every member.         */
/*                                                                     */
/*    theme     one of THEME_KEYS                                      */
/*    accent    "#rrggbb": the brand wall, and Neon's glow             */
/*    logo      a small PNG/JPEG/WebP data URL, or null. Kept on the   */
/*              workspace document itself, so it needs no upload       */
/*              service: the page shrinks it before sending, and       */
/*              MAX_LOGO_BYTES caps it. Never SVG: an SVG can carry    */
/*              script.                                                */
/*    showName  the business name on the brand wall                    */
/*                                                                     */
/*  Each theme is a palette for the 3D office: floors, walls, the view  */
/*  out of the windows, furniture and light. Pure.                     */
/* ------------------------------------------------------------------ */

export const THEME_KEYS = ["orbit", "daylight", "blueprint", "neon"] as const;
export type ThemeKey = (typeof THEME_KEYS)[number];

/** Colours are "#rrggbb", for three.js materials and the Customise swatches alike. */
export interface OfficeTheme {
  label: string;
  description: string;
  /** Behind the office: a radial gradient, centre to edge. */
  backdrop: [string, string, string];
  /** Floor planks, alternated. */
  planks: [string, string, string, string];
  /** The slab the floor sits on, and its lit edge. */
  base: string;
  baseTrim: string;
  wallBack: string;
  wallSide: string;
  /** The cap along the walls and the partitions. */
  trim: string;
  /** Window frames, chair frames, desk legs. */
  frame: string;
  sill: string;
  /** The view out of the windows: sky top to bottom, then the city's two layers. */
  sky: [string, string, string];
  city: [string, string];
  /** Lit windows in the city. */
  cityLights: string;
  tableTop: string;
  /** Cubicle partitions of people with no department colour. */
  partitions: [string, string, string, string];
  /** The meeting rooms' colours, room by room. */
  rooms: [string, string, string, string];
  lounge: string;
  sofa: string;
  cushion: string;
  plantPot: string;
  leaves: [string, string, string];
  /** A lit desk screen's background. Null takes the business's accent. */
  screen: string | null;
  screenOff: string;
  sun: { colour: string; intensity: number };
  ambient: { colour: string; ground: string; intensity: number };
  /** Trim and screens glow in the accent (Neon). */
  glow: boolean;
}

export const THEMES: Record<ThemeKey, OfficeTheme> = {
  orbit: {
    label: "Orbit",
    description: "Night glass: slate floors, cool light, your accent on the trim.",
    backdrop: ["#2a3550", "#141b2b", "#090d16"],
    planks: ["#39435a", "#3d4860", "#363f55", "#414c66"],
    base: "#121826",
    baseTrim: "#5b6b8c",
    wallBack: "#4a5672",
    wallSide: "#56637f",
    trim: "#8d9bbb",
    frame: "#1c2232",
    sill: "#c9d3ea",
    sky: ["#0b1026", "#1d2b55", "#3d5287"],
    city: ["#2a3863", "#1a2446"],
    cityLights: "#ffd98a",
    tableTop: "#8a95ad",
    partitions: ["#55708a", "#5d6b8c", "#6c6797", "#7a6a92"],
    rooms: ["#5f6a9c", "#4f7a92", "#8a6a8f", "#5d8a78"],
    lounge: "#3f6f73",
    sofa: "#6f7fa8",
    cushion: "#a9b6d6",
    plantPot: "#c9d3ea",
    leaves: ["#3f9a78", "#5db07a", "#2c7a63"],
    screen: null,
    screenOff: "#1c2232",
    sun: { colour: "#dfe8ff", intensity: 1.6 },
    ambient: { colour: "#c4d2ff", ground: "#2a3045", intensity: 1.5 },
    glow: false,
  },
  daylight: {
    label: "Daylight",
    description: "A warm studio: oak floors, sunset windows, plants.",
    backdrop: ["#44385e", "#211e35", "#131322"],
    planks: ["#e7b484", "#eabd92", "#e5b78d", "#eec095"],
    base: "#524875",
    baseTrim: "#9d87cb",
    wallBack: "#aaa2ce",
    wallSide: "#c7bce1",
    trim: "#f4e6fc",
    frame: "#333147",
    sill: "#fff2dd",
    sky: ["#849dff", "#ffceb4", "#ffd696"],
    city: ["#a4a0cf", "#7475a4"],
    cityLights: "#ffe2b9",
    tableTop: "#ffd296",
    partitions: ["#6d93a4", "#667c9d", "#9185b3", "#9d7ea6"],
    rooms: ["#8e83c7", "#6f9cb7", "#c7948e", "#83b79a"],
    lounge: "#629796",
    sofa: "#d88669",
    cushion: "#ffb278",
    plantPot: "#fff2dd",
    leaves: ["#339575", "#69b360", "#267b63"],
    screen: "#5140a1",
    screenOff: "#333147",
    sun: { colour: "#ffedd7", intensity: 2.03 },
    ambient: { colour: "#fffaff", ground: "#ffdfeb", intensity: 1.85 },
    glow: false,
  },
  blueprint: {
    label: "Blueprint",
    description: "An architect's model: navy floor, pale furniture, white line work.",
    backdrop: ["#1d4a7e", "#0e2747", "#081a31"],
    planks: ["#1f4f86", "#22558f", "#1d4b80", "#245a96"],
    base: "#0b2240",
    baseTrim: "#9cc6ff",
    wallBack: "#2d5f9a",
    wallSide: "#356aa8",
    trim: "#e3efff",
    frame: "#0e2747",
    sill: "#e3efff",
    sky: ["#0e2747", "#24589a", "#6a9fd8"],
    city: ["#3a6cab", "#244f86"],
    cityLights: "#dcebff",
    tableTop: "#dbe9fb",
    partitions: ["#9cc0e8", "#8db3df", "#a9c6ea", "#b5cff0"],
    rooms: ["#4c7fc0", "#3f8ab0", "#6a78c4", "#4a9aa0"],
    lounge: "#3e78a8",
    sofa: "#cfe0f6",
    cushion: "#9cc6ff",
    plantPot: "#e3efff",
    leaves: ["#7fd4b0", "#a6e3c4", "#5cbf98"],
    screen: "#7dd3fc",
    screenOff: "#0e2747",
    sun: { colour: "#ffffff", intensity: 1.7 },
    ambient: { colour: "#e2eeff", ground: "#0e2747", intensity: 1.6 },
    glow: false,
  },
  neon: {
    label: "Neon",
    description: "Night shift: dark floors, edges and screens lit in your colour.",
    backdrop: ["#24123f", "#0d0819", "#05040a"],
    planks: ["#1a1626", "#1d1829", "#171321", "#1f1a2d"],
    base: "#07060d",
    baseTrim: "#ffffff",
    wallBack: "#211c38",
    wallSide: "#272140",
    trim: "#ffffff",
    frame: "#0c0a16",
    sill: "#2c2648",
    sky: ["#05040a", "#1a0f33", "#4a1660"],
    city: ["#2a1a4a", "#170f2c"],
    cityLights: "#ff5fd2",
    tableTop: "#2f2950",
    partitions: ["#3a3260", "#33305a", "#45356a", "#3d2f5e"],
    rooms: ["#3f2f73", "#2b3f6b", "#5a2a63", "#2a5550"],
    lounge: "#22304a",
    sofa: "#3b2f66",
    cushion: "#5a4a99",
    plantPot: "#2c2648",
    leaves: ["#2fd99a", "#52f0b0", "#1fa77a"],
    screen: null,
    screenOff: "#141022",
    sun: { colour: "#b9a8ff", intensity: 1.1 },
    ambient: { colour: "#8a7cff", ground: "#0b0815", intensity: 1.2 },
    glow: true,
  },
};

/* ---------- each business's settings ---------- */

export interface OfficeSettings {
  theme: ThemeKey;
  accent: string;
  logo: string | null;
  showName: boolean;
}

/** OrbitOS teal, the accent until a business picks its own. */
export const DEFAULT_ACCENT = "#2dd4bf";
export const DEFAULT_OFFICE: OfficeSettings = { theme: "orbit", accent: DEFAULT_ACCENT, logo: null, showName: true };

/** The most a logo may weigh as stored, data URL and all. */
export const MAX_LOGO_BYTES = 150_000;

const HEX = /^#[0-9a-f]{6}$/i;
const LOGO = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

export const isThemeKey = (v: unknown): v is ThemeKey => typeof v === "string" && (THEME_KEYS as readonly string[]).includes(v);

/** Whether `v` is a logo this workspace may store: a small PNG, JPEG or WebP data URL. */
export function isStorableLogo(v: unknown): v is string {
  return typeof v === "string" && v.length <= MAX_LOGO_BYTES && LOGO.test(v);
}

/** The settings as stored, with defaults for anything missing or malformed. For reading. */
export function officeSettingsOf(stored: unknown): OfficeSettings {
  const s = stored && typeof stored === "object" ? (stored as Record<string, unknown>) : {};
  return {
    theme: isThemeKey(s.theme) ? s.theme : DEFAULT_OFFICE.theme,
    accent: typeof s.accent === "string" && HEX.test(s.accent) ? s.accent.toLowerCase() : DEFAULT_ACCENT,
    logo: isStorableLogo(s.logo) ? s.logo : null,
    showName: typeof s.showName === "boolean" ? s.showName : true,
  };
}

/**
 * Settings sent to be saved, checked whole: the settings, or the reason they
 * can't be. Stricter than `officeSettingsOf`, which forgives on reading;
 * a save with anything wrong in it saves nothing.
 */
export function parseOfficeSettings(input: unknown): { ok: true; settings: OfficeSettings } | { ok: false; error: string } {
  if (!input || typeof input !== "object") return { ok: false, error: "Nothing to save." };
  const s = input as Record<string, unknown>;
  if (!isThemeKey(s.theme)) return { ok: false, error: "Pick one of the office themes." };
  if (typeof s.accent !== "string" || !HEX.test(s.accent)) return { ok: false, error: "The accent must be a colour like #2dd4bf." };
  if (s.logo !== null && s.logo !== undefined && !isStorableLogo(s.logo)) {
    return { ok: false, error: "The logo must be a PNG, JPEG or WebP image under 150 KB." };
  }
  if (typeof s.showName !== "boolean") return { ok: false, error: "Say whether to show the business name." };
  return { ok: true, settings: { theme: s.theme, accent: s.accent.toLowerCase(), logo: (s.logo as string | null) ?? null, showName: s.showName } };
}

/** "#rrggbb" as "r g b", for `rgb(… / a)`. */
export function hexToRgb(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

/** Black or white, whichever reads better on `hex`. */
export function inkOn(hex: string): string {
  const [r, g, b] = hexToRgb(hex).split(" ").map((v) => Number(v) / 255);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return luminance > 0.4 ? "#111111" : "#ffffff";
}
