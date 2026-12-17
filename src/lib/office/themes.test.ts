import { describe, expect, it } from "vitest";
import {
  DEFAULT_ACCENT,
  DEFAULT_OFFICE,
  hexToRgb,
  inkOn,
  isStorableLogo,
  MAX_LOGO_BYTES,
  officeSettingsOf,
  parseOfficeSettings,
  THEME_KEYS,
  THEMES,
} from "./themes";

const PNG = "data:image/png;base64,iVBORw0KGgo=";

describe("themes", () => {
  it("defines every theme it offers", () => {
    for (const key of THEME_KEYS) expect(THEMES[key].label).toBeTruthy();
  });
});

describe("officeSettingsOf", () => {
  it("gives the defaults for a workspace that has never set any", () => {
    expect(officeSettingsOf(undefined)).toEqual(DEFAULT_OFFICE);
    expect(officeSettingsOf(null)).toEqual(DEFAULT_OFFICE);
  });

  it("keeps what is valid and drops what is not, field by field", () => {
    expect(officeSettingsOf({ theme: "neon", accent: "#22D3EE", logo: "javascript:alert(1)", showName: false })).toEqual({
      theme: "neon",
      accent: "#22d3ee",
      logo: null,
      showName: false,
    });
    expect(officeSettingsOf({ theme: "castle", accent: "red" })).toEqual({ ...DEFAULT_OFFICE, accent: DEFAULT_ACCENT });
  });
});

describe("parseOfficeSettings", () => {
  const good = { theme: "daylight", accent: "#1D3A6E", logo: PNG, showName: true };

  it("accepts a complete, valid save and normalises the colour", () => {
    expect(parseOfficeSettings(good)).toEqual({ ok: true, settings: { ...good, accent: "#1d3a6e" } });
    expect(parseOfficeSettings({ ...good, logo: null })).toMatchObject({ ok: true, settings: { logo: null } });
  });

  it("refuses the whole save when any part is wrong", () => {
    expect(parseOfficeSettings({ ...good, theme: "castle" }).ok).toBe(false);
    expect(parseOfficeSettings({ ...good, accent: "#fff" }).ok).toBe(false);
    expect(parseOfficeSettings({ ...good, showName: "yes" }).ok).toBe(false);
    expect(parseOfficeSettings(null).ok).toBe(false);
  });

  it("refuses an SVG logo, a remote one, and one over the size limit", () => {
    expect(parseOfficeSettings({ ...good, logo: "data:image/svg+xml;base64,PHN2Zz4=" }).ok).toBe(false);
    expect(parseOfficeSettings({ ...good, logo: "https://example.com/logo.png" }).ok).toBe(false);
    const huge = "data:image/png;base64," + "A".repeat(MAX_LOGO_BYTES);
    expect(isStorableLogo(huge)).toBe(false);
    expect(parseOfficeSettings({ ...good, logo: huge }).ok).toBe(false);
  });
});

describe("colour helpers", () => {
  it("turns a hex colour into rgb channels", () => {
    expect(hexToRgb("#22d3ee")).toBe("34 211 238");
  });

  it("picks text that reads on the colour", () => {
    expect(inkOn("#ffffff")).toBe("#111111");
    expect(inkOn("#0b1020")).toBe("#ffffff");
  });
});

describe("theme names", () => {
  it("names each theme in words, not a colour", () => {
    for (const key of THEME_KEYS) {
      expect(THEMES[key].label).toMatch(/^[A-Z][a-z]+$/);
      expect(THEMES[key].description.length).toBeGreaterThan(10);
    }
  });
});

describe("theme palettes", () => {
  it("gives every colour as #rrggbb, which three.js and CSS both read", () => {
    const colours = (v: unknown): string[] =>
      typeof v === "string" ? [v] : Array.isArray(v) ? v.flatMap(colours) : v && typeof v === "object" ? Object.values(v).flatMap(colours) : [];
    for (const key of THEME_KEYS) {
      const { label: _label, description: _description, ...palette } = THEMES[key];
      const found = colours(palette);
      expect(found.length).toBeGreaterThan(30);
      for (const c of found) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});
