"use client";

import { CircleHelp } from "lucide-react";
import { useTour } from "@/components/tours/tour-provider";
import { cn } from "@/lib/utils/classnames";

/* ------------------------------------------------------------------ */
/*  Tour Button                                                        */
/*                                                                     */
/*  Replays the current page's tour. Shaped like the gear beside it,   */
/*  and absent on a page with no tour rather than doing nothing.       */
/* ------------------------------------------------------------------ */

export function TourButton({ className }: { className?: string }) {
  const { available, start } = useTour();
  if (!available) return null;

  return (
    <button
      type="button"
      onClick={start}
      data-tour="help"
      aria-label="Show me around this page"
      title="Show me around"
      className={cn(
        "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-muted",
        "transition-[color,background-color,transform] duration-quick ease-spring",
        "hover:bg-surface-control/50 hover:text-ink",
        "active:scale-[0.96] active:duration-press active:ease-press [-webkit-tap-highlight-color:transparent]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-base",
        className
      )}
    >
      <CircleHelp className="h-4 w-4 [stroke-width:1.75]" aria-hidden />
    </button>
  );
}
