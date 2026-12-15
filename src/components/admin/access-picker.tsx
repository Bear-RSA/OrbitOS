"use client";

import { useId } from "react";

import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  ACCESS_PRESETS,
  PAGE_KEYS,
  PAGE_LABEL,
  parseAccessGrant,
  type AccessGrant,
  type DeskLevel,
  type PageKey,
} from "@/lib/access/pages";

/* ------------------------------------------------------------------ */
/*  The access checklist                                               */
/*                                                                     */
/*  A starting point, the pages, and the sales desk level. Shared by   */
/*  the invite form and the Access section. `value` is null until      */
/*  someone chooses, so nobody is let into everything by default.      */
/* ------------------------------------------------------------------ */

const DESK_OPTIONS: { value: DeskLevel; label: string }[] = [
  { value: "none", label: "No access" },
  { value: "employee", label: "Employee: own and unassigned leads" },
  { value: "admin", label: "Admin: everything, tenders and money too" },
];

const same = (a: AccessGrant | null, b: AccessGrant) =>
  a !== null && a.desk === b.desk && a.pages.join() === b.pages.join();

export function AccessPicker({
  value,
  onChange,
  salesDesk,
  disabled,
}: {
  value: AccessGrant | null;
  onChange: (next: AccessGrant) => void;
  /** Whether this workspace has the sales desk to give. */
  salesDesk: boolean;
  disabled?: boolean;
}) {
  const id = useId();

  // Through the server's own check, so what is ticked is what will be saved.
  const set = (next: AccessGrant) => {
    const clean = parseAccessGrant(next, salesDesk);
    if (clean) onChange(clean);
  };

  const preset = value
    ? ACCESS_PRESETS.find((p) => same(parseAccessGrant(p.grant, salesDesk), value))?.id ?? "custom"
    : "";

  const toggle = (page: PageKey) => {
    if (!value) return;
    const pages = value.pages.includes(page) ? value.pages.filter((p) => p !== page) : [...value.pages, page];
    set({ ...value, pages });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-preset`}>Access: start from</Label>
        <Select
          value={preset}
          disabled={disabled}
          onValueChange={(next) => {
            const chosen = ACCESS_PRESETS.find((p) => p.id === next);
            if (chosen) set(chosen.grant);
          }}
        >
          <SelectTrigger id={`${id}-preset`} className="w-full sm:max-w-xs">
            <SelectValue placeholder="Choose their access" />
          </SelectTrigger>
          <SelectContent>
            {ACCESS_PRESETS.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.label}
              </SelectItem>
            ))}
            {preset === "custom" && <SelectItem value="custom">Custom</SelectItem>}
          </SelectContent>
        </Select>
      </div>

      {value && (
        <>
          <fieldset disabled={disabled}>
            <legend className="mb-2 text-[13px] font-medium text-ink-muted">Pages they can open</legend>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
              {PAGE_KEYS.filter((page) => page !== "desk").map((page) => (
                <label key={page} className="flex min-h-9 cursor-pointer items-center gap-2.5 text-[13px] text-ink">
                  <input
                    type="checkbox"
                    checked={value.pages.includes(page)}
                    onChange={() => toggle(page)}
                    className="h-4 w-4 shrink-0 accent-current focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  />
                  {PAGE_LABEL[page]}
                </label>
              ))}
            </div>
            <p className="mt-2 text-[12px] text-ink-dim">Dashboard, Settings and their own profile are always open.</p>
          </fieldset>

          {salesDesk && (
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-desk`}>Sales desk</Label>
              <Select
                value={value.desk}
                disabled={disabled}
                onValueChange={(desk) => set({ ...value, desk: desk as DeskLevel })}
              >
                <SelectTrigger id={`${id}-desk`} className="w-full sm:max-w-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DESK_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </>
      )}
    </div>
  );
}
