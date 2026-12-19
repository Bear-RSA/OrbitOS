import { BRAND, MIRAISTACK_LOGO } from "./brand";

/* ------------------------------------------------------------------ */
/*  How the company's papers look                                      */
/*                                                                     */
/*  Invoices, receipts, payslips and proposals take the company's own  */
/*  logo, colours, typeface and footer lines, set once in the desk's   */
/*  Settings, Branding. Stored as two desk records:                    */
/*    settings/brand  colours, typeface, header style, footer lines   */
/*    settings/logo   the logo, a small PNG, JPEG or WebP data URL     */
/*                    (saved by /api/desk/brand, too big for a patch)  */
/*                                                                     */
/*  Any two colours a person picks still give a readable page: text   */
/*  on a coloured band turns white or near-black, whichever reads, and */
/*  the colour used for headings on white is darkened until it reads. */
/*  Nothing here loads anything: fonts are system ones and the logo is */
/*  inlined, so the papers keep their CSP of default-src 'none'.      */
/* ------------------------------------------------------------------ */

export type PaperFont = "sans" | "serif" | "modern";
export type PaperHeader = "band" | "light";
export type PaperKind = "invoice" | "receipt" | "payslip" | "proposal";

export type PaperBrand = {
  /** Main colour: the header band and the amount boxes. "" for the default. */
  color: string;
  /** Accent: rules, headings and links. "" to follow the main colour. */
  accent: string;
  font: PaperFont;
  header: PaperHeader;
  /** The line at the foot of each kind of paper. "" for the standard wording. */
  footers: Record<PaperKind, string>;
};

/** `home` is true for MiraiStack's own workspace only (by its id, never its name): its papers keep MiraiStack's logo and palette until it picks its own. */
export type PaperLook = { brand: PaperBrand; logo: string; saved: boolean; home?: boolean };

export const PAPER_KINDS: PaperKind[] = ["invoice", "receipt", "payslip", "proposal"];

export const DEFAULT_FOOTERS: Record<PaperKind, string> = {
  invoice: "Please use the invoice number as your payment reference. Thank you for your business.",
  receipt: "Thank you for your payment. Please keep this receipt for your records.",
  payslip: "This payslip is confidential to the employee named above. Keep it for your tax records.",
  proposal: "",
};

export const FONT_STACKS: Record<PaperFont, string> = {
  sans: '-apple-system,"Segoe UI",Inter,Roboto,Helvetica,Arial,sans-serif',
  serif: 'Georgia,Cambria,"Times New Roman",Times,serif',
  modern: '"Avenir Next",Avenir,"Century Gothic","Trebuchet MS",Futura,Verdana,sans-serif',
};

/** The biggest logo kept, as data-URL text (about 150 KB of image). */
export const MAX_LOGO_CHARS = 200_000;

const HEX = /^#[0-9a-f]{6}$/;

/** A #rrggbb colour, or "" for anything else (#rgb is widened). */
export function cleanColor(v: unknown): string {
  let s = String(v ?? "").trim().toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(s)) s = "#" + [...s.slice(1)].map((c) => c + c).join("");
  return HEX.test(s) ? s : "";
}

export function cleanBrand(raw: unknown): PaperBrand {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const f = (r.footers && typeof r.footers === "object" ? r.footers : {}) as Record<string, unknown>;
  return {
    color: cleanColor(r.color),
    accent: cleanColor(r.accent),
    font: r.font === "serif" || r.font === "modern" ? r.font : "sans",
    header: r.header === "light" ? "light" : "band",
    footers: Object.fromEntries(
      PAPER_KINDS.map((k) => [k, String(f[k] ?? "").replace(/\r/g, "").trim().slice(0, 400)])
    ) as Record<PaperKind, string>,
  };
}

const MAGIC: Record<string, (b: Buffer) => boolean> = {
  png: (b) => b.length > 8 && b.readUInt32BE(0) === 0x89504e47,
  jpeg: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  webp: (b) => b.length > 12 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP",
};

/**
 * A logo the papers may show: a PNG, JPEG or WebP data URL whose bytes are
 * what it says, within the size limit. SVG is refused (it can carry script).
 * "" for anything else.
 */
export function cleanLogo(v: unknown): string {
  const s = String(v ?? "");
  if (!s || s.length > MAX_LOGO_CHARS) return "";
  const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(s);
  if (!m) return "";
  const bytes = Buffer.from(m[2].slice(0, 24), "base64");
  return MAGIC[m[1]](bytes) ? s : "";
}

/** The look from the desk's settings records (either may be missing). */
export function paperLook(brandDoc: unknown, logoDoc: unknown, home = false): PaperLook {
  const logo = cleanLogo((logoDoc as { logo?: unknown } | null | undefined)?.logo);
  return { brand: cleanBrand(brandDoc), logo, saved: !!brandDoc || !!logo, home };
}

/** The look from a list of desk settings records, as the server's readers get them. */
export function paperLookFrom(settings: Array<{ id?: unknown; [k: string]: unknown }>, home = false): PaperLook {
  return paperLook(settings.find((s) => s.id === "brand") ?? null, settings.find((s) => s.id === "logo") ?? null, home);
}

/* ---------- colour ---------- */

const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const toHex = (c: number[]) => "#" + c.map((x) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, "0")).join("");

function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** `a` blended toward `b` by `t` (0 is all a, 1 is all b). */
export function mix(a: string, b: string, t: number): string {
  const [p, q] = [rgb(a), rgb(b)];
  return toHex(p.map((v, i) => v + (q[i] - v) * t));
}

/** `hex` darkened just enough to read on white at `ratio`. */
export function readableOnWhite(hex: string, ratio = 4.5): string {
  let c = hex;
  for (let i = 0; i < 20 && contrast(c, "#ffffff") < ratio; i++) c = mix(c, "#000000", 0.12);
  return c;
}

const INK = "#16181d";

/** White or near-black, whichever reads better on `bg`. */
export const textOn = (bg: string) => (contrast("#ffffff", bg) >= contrast(INK, bg) ? "#ffffff" : INK);

export type PaperTheme = {
  font: string;
  ink: string;
  muted: string;
  /** The header: its background, text, quieter text, and the colour of its labels. */
  head: { bg: string; fg: string; dim: string; label: string; rule: string };
  /** Headings, table rules and links on white. */
  accent: string;
  /** A pale tint of the accent, behind notes. */
  wash: string;
  /** Row lines. */
  line: string;
  /** The amount boxes (amount due, net pay, amount received). */
  strong: { bg: string; fg: string; edge: string; figure: string };
  /** The logo as a data URL, or "" to print the company's name. */
  logo: string;
};

const NEUTRAL = { color: "#1f2a37", accent: "#2b6cb0" };

/** The colours, type and logo a paper is drawn with. */
export function paperTheme(look?: PaperLook): PaperTheme {
  const mirai = !!look?.home;
  const b = look?.brand ?? cleanBrand(null);
  const font = FONT_STACKS[b.font];
  const logo = look?.logo || (mirai && b.header === "band" ? MIRAISTACK_LOGO : "");

  // MiraiStack's own palette until it picks colours of its own.
  if (mirai && !b.color && !b.accent) {
    const head =
      b.header === "light"
        ? { bg: "#ffffff", fg: INK, dim: "#55636a", label: BRAND.teal, rule: BRAND.cyan }
        : { bg: BRAND.night, fg: "#ffffff", dim: "#a8c6cb", label: BRAND.cyan, rule: BRAND.cyan };
    return {
      font,
      ink: "#10181b",
      muted: "#66747a",
      head,
      accent: BRAND.teal,
      wash: BRAND.wash,
      line: "#dcebed",
      strong: { bg: BRAND.night, fg: "#ffffff", edge: BRAND.cyan, figure: BRAND.cyan },
      logo,
    };
  }

  const main = b.color || NEUTRAL.color;
  const acc = b.accent || b.color || NEUTRAL.accent;
  const accent = readableOnWhite(acc);
  const fgMain = textOn(main);
  // The accent shows on the band only where it reads there.
  const accOnMain = contrast(acc, main) >= 3 ? acc : fgMain;
  const head =
    b.header === "light"
      ? { bg: "#ffffff", fg: INK, dim: "#585d68", label: accent, rule: acc }
      : { bg: main, fg: fgMain, dim: mix(fgMain, main, 0.3), label: accOnMain, rule: acc };
  return {
    font,
    ink: INK,
    muted: "#646a74",
    head,
    accent,
    wash: mix(acc, "#ffffff", 0.9),
    line: mix(acc, "#ffffff", 0.82),
    strong: { bg: main, fg: fgMain, edge: acc, figure: accOnMain },
    logo,
  };
}

/** The footer line for a paper: the company's own, or the standard one. */
export const footerFor = (look: PaperLook | undefined, kind: PaperKind) => look?.brand.footers[kind] || DEFAULT_FOOTERS[kind];

/**
 * The look to draw a paper with: the saved one, or for an on-screen preview
 * (format "html") the unsaved branding the Settings page sends as
 * {look: {brand, logo}}, so a change can be seen before it is saved.
 * A PDF always uses what is saved.
 */
export function previewLook(body: Record<string, unknown>, saved: PaperLook): PaperLook {
  const l = body.look;
  if (body.format === "pdf" || !l || typeof l !== "object") return saved;
  const r = l as Record<string, unknown>;
  const logo = "logo" in r ? cleanLogo(r.logo) : saved.logo;
  return { brand: "brand" in r ? cleanBrand(r.brand) : saved.brand, logo, saved: true, home: saved.home };
}
