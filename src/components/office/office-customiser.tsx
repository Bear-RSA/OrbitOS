"use client";

import { useRef, useState } from "react";
import { Check, ImagePlus, Trash2 } from "lucide-react";
import { MAX_LOGO_BYTES, THEME_KEYS, THEMES, type OfficeSettings, type ThemeKey } from "@/lib/office/themes";
import { cn } from "@/lib/utils/classnames";

/* ------------------------------------------------------------------ */
/*  Make the office yours: theme, accent, logo, name                   */
/*                                                                     */
/*  Owners only (the page decides; the save action checks again). It   */
/*  edits a draft the floor shows as it changes, so nothing is saved   */
/*  until Save. The logo is shrunk here, in the browser, to fit the    */
/*  brand wall and the size the workspace document can hold, so a      */
/*  large file from a designer still works.                            */
/* ------------------------------------------------------------------ */

const PRESETS = ["#2dd4bf", "#22d3ee", "#3b82f6", "#8b5cf6", "#f43f5e", "#f59e0b", "#10b981"];

/** The longest a logo is drawn on the brand wall, at twice its screen size. */
const LOGO_MAX_W = 480;
const LOGO_MAX_H = 160;
const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];

/**
 * The file, as a data URL small enough to store: scaled to fit the wall,
 * then WebP at falling quality until it fits. Null when it can't be made to.
 */
async function shrinkLogo(file: File): Promise<string | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("unreadable"));
      el.src = url;
    });
    let ratio = Math.min(1, LOGO_MAX_W / img.naturalWidth, LOGO_MAX_H / img.naturalHeight);
    for (let attempt = 0; attempt < 4; attempt++) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.92, 0.8, 0.65]) {
        const data = canvas.toDataURL("image/webp", quality);
        // Browsers without WebP encoding hand back PNG; that is allowed too.
        if (data.length <= MAX_LOGO_BYTES && /^data:image\/(webp|png);/.test(data)) return data;
      }
      ratio *= 0.7;
    }
    return null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function ThemeSwatch({ theme: key, accent }: { theme: ThemeKey; accent: string }) {
  const t = THEMES[key];
  const lit = t.screen ?? accent;
  // A corner of the office: floor, two walls, a desk with its screen, in the theme's own colours.
  return (
    <svg
      viewBox="0 0 80 48"
      className="h-12 w-full rounded-md"
      style={{ background: `radial-gradient(circle at 50% 50%, ${t.backdrop[0]}, ${t.backdrop[2]})` }}
      aria-hidden="true"
    >
      <polygon points="40,12 70,27 40,42 10,27" style={{ fill: t.planks[0] }} />
      <polygon points="40,42 70,27 70,29 40,44 10,29 10,27" style={{ fill: t.base }} />
      <polygon points="10,27 40,12 40,3 10,18" style={{ fill: t.wallBack }} />
      <polygon points="40,12 70,27 70,18 40,3" style={{ fill: t.wallSide }} />
      <polygon points="18,19 30,13 30,8 18,14" style={{ fill: t.sky[1] }} />
      <polygon points="48,8 60,14 60,19 48,13" style={{ fill: accent, opacity: 0.9 }} />
      <polygon points="34,29 46,23 52,26 40,32" style={{ fill: t.tableTop }} />
      <polygon points="34,29 40,32 40,35 34,32" style={{ fill: t.frame }} />
      <polygon points="40,32 52,26 52,29 40,35" style={{ fill: t.frame, opacity: 0.8 }} />
      <rect x="40" y="19" width="7" height="5" rx="1" style={{ fill: lit }} />
    </svg>
  );
}

export function OfficeCustomiser({
  draft,
  onChange,
  onSave,
  onCancel,
  saving,
  error,
  dirty,
}: {
  draft: OfficeSettings;
  onChange: (next: OfficeSettings) => void;
  onSave: () => void;
  onCancel: () => void;
  saving: boolean;
  error: string | null;
  dirty: boolean;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);

  async function pickLogo(file: File | undefined) {
    setLogoError(null);
    if (!file) return;
    if (!LOGO_TYPES.includes(file.type)) {
      setLogoError("Use a PNG, JPEG or WebP image.");
      return;
    }
    setReading(true);
    const logo = await shrinkLogo(file);
    setReading(false);
    if (!logo) setLogoError("That image couldn't be read. Try a PNG with a transparent background.");
    else onChange({ ...draft, logo });
  }

  return (
    <div className="rounded-2xl bg-surface-card/70 p-5 ring-1 ring-line/[0.06]">
      <h2 className="text-[15px] font-medium tracking-tight text-ink-strong">Make it yours</h2>
      <p className="mt-1 text-[12px] text-ink-dim">Everyone in the workspace sees this office. Changes show on the floor as you make them.</p>

      <fieldset className="mt-5">
        <legend className="text-[12px] text-ink-dim">Theme</legend>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {THEME_KEYS.map((key) => {
            const active = draft.theme === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onChange({ ...draft, theme: key })}
                aria-pressed={active}
                title={THEMES[key].description}
                className={cn(
                  "flex flex-col gap-1.5 rounded-xl p-1.5 text-left ring-1 transition-colors",
                  active ? "bg-surface-control ring-focus" : "ring-line/[0.06] hover:bg-surface-hover"
                )}
              >
                <ThemeSwatch theme={key} accent={draft.accent} />
                <span className="flex items-center justify-between px-0.5 text-[12px] text-ink">
                  {THEMES[key].label}
                  {active && <Check className="h-3 w-3 text-ink-muted" />}
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="mt-5">
        <legend className="text-[12px] text-ink-dim">Accent</legend>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {PRESETS.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => onChange({ ...draft, accent: hex })}
              aria-label={`Accent ${hex}`}
              aria-pressed={draft.accent === hex}
              className={cn(
                "h-6 w-6 rounded-full ring-2 ring-offset-2 ring-offset-surface-card transition-shadow",
                draft.accent === hex ? "ring-focus" : "ring-transparent hover:ring-line/20"
              )}
              style={{ background: hex }}
            />
          ))}
          <label className="ml-1 flex h-7 items-center gap-1.5 rounded-lg bg-surface-control px-2 text-[11px] text-ink-muted">
            <input
              type="color"
              value={draft.accent}
              onChange={(e) => onChange({ ...draft, accent: e.target.value.toLowerCase() })}
              className="h-4 w-4 cursor-pointer appearance-none rounded border-0 bg-transparent p-0"
              aria-label="Choose any accent colour"
            />
            {draft.accent}
          </label>
        </div>
      </fieldset>

      <fieldset className="mt-5">
        <legend className="text-[12px] text-ink-dim">Logo</legend>
        <div className="mt-2 flex items-center gap-2">
          <div className="flex h-12 flex-1 items-center justify-center overflow-hidden rounded-lg bg-surface-sunken ring-1 ring-line/[0.06]">
            {draft.logo ? (
              // eslint-disable-next-line @next/next/no-img-element -- a data URL, nothing for next/image to optimise
              <img src={draft.logo} alt="Your logo" className="max-h-10 max-w-full object-contain" />
            ) : (
              <span className="text-[11px] text-ink-faint">No logo yet</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={reading}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-control text-ink transition-colors hover:bg-surface-hover disabled:opacity-40"
            aria-label={draft.logo ? "Replace the logo" : "Add a logo"}
            title={draft.logo ? "Replace the logo" : "Add a logo"}
          >
            <ImagePlus className="h-4 w-4" />
          </button>
          {draft.logo && (
            <button
              type="button"
              onClick={() => onChange({ ...draft, logo: null })}
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-control text-ink transition-colors hover:bg-surface-hover"
              aria-label="Remove the logo"
              title="Remove the logo"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
          <input
            ref={fileInput}
            type="file"
            accept={LOGO_TYPES.join(",")}
            className="hidden"
            onChange={(e) => {
              void pickLogo(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
        <p className="mt-1.5 text-[11px] text-ink-faint">PNG, JPEG or WebP. A wide logo on a clear background looks best on the wall.</p>
        {logoError && <p className="mt-1.5 text-[12px] text-orbit-red">{logoError}</p>}
      </fieldset>

      <label className="mt-5 flex cursor-pointer items-center justify-between text-[13px] text-ink">
        Show the business name
        <input
          type="checkbox"
          checked={draft.showName}
          onChange={(e) => onChange({ ...draft, showName: e.target.checked })}
          className="h-4 w-4 accent-current"
        />
      </label>

      {error && <p className="mt-4 text-[12px] text-orbit-red">{error}</p>}

      <div className="mt-5 flex gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="flex h-9 flex-1 items-center justify-center rounded-lg bg-surface-control text-[12px] text-ink transition-colors hover:bg-surface-hover"
        >
          {dirty ? "Cancel" : "Close"}
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={!dirty || saving}
          className="flex h-9 flex-1 items-center justify-center rounded-lg bg-ink text-[12px] font-medium text-on-ink transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}
