"use client";

import type { UseFormRegisterReturn } from "react-hook-form";
import { Label } from "@/components/ui/label";
import { REPEAT_OPTIONS } from "@/lib/tasks/repeat";

/**
 * "Repeat" in the task dialogs. A native select, styled like the inputs
 * beside it, so it works with the keyboard and on phones for free.
 */
export function RepeatField({ id, registration }: { id: string; registration: UseFormRegisterReturn }) {
  return (
    <div className="space-y-2.5">
      <Label htmlFor={id}>Repeat</Label>
      <select
        id={id}
        {...registration}
        className="flex h-12 w-full cursor-pointer rounded-lg border-0 bg-surface-lowest px-4 py-2 text-[14px] text-on-surface transition-all duration-300 focus-visible:bg-surface-low focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary/20"
      >
        <option value="none">Doesn&apos;t repeat</option>
        {REPEAT_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <p className="text-[12px] font-light text-ink-dim">
        When it&apos;s marked done, the next one is added with the next due date.
      </p>
    </div>
  );
}
