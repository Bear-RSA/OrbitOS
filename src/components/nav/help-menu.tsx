"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleHelp, GraduationCap, Route } from "lucide-react";
import { useTour } from "@/components/tours/tour-provider";
import { GlassSurface } from "@/components/ui/glass-surface";
import { cn } from "@/lib/utils/classnames";

/* ------------------------------------------------------------------ */
/*  Help Menu                                                          */
/*                                                                     */
/*  The question mark beside the gear: replay this page's tour, or     */
/*  open the Learn guides. The tour row is absent on a page with no    */
/*  tour. Inside Learn the icon thickens, as the gear does on Settings.*/
/* ------------------------------------------------------------------ */

const ROW = cn(
  "flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-surface-hover",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
);

export function HelpMenu({ className }: { className?: string }) {
  const { available, start } = useTour();
  const pathname = usePathname();
  const inLearn = pathname === "/learn" || pathname.startsWith("/learn/");
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  /* Click-away and Escape, bound only while open, as in the status menu. */
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((was) => !was)}
        data-tour="help"
        aria-label="Help"
        aria-expanded={open}
        title="Help"
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
          "transition-[color,background-color,transform] duration-quick ease-spring",
          "active:scale-[0.96] active:duration-press active:ease-press [-webkit-tap-highlight-color:transparent]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-base",
          inLearn ? "text-ink-strong" : "text-ink-muted hover:bg-surface-control/50 hover:text-ink"
        )}
      >
        <CircleHelp
          className={cn(
            "h-4 w-4 transition-[stroke-width] duration-quick ease-spring",
            inLearn ? "[stroke-width:2.6]" : "[stroke-width:1.75]"
          )}
          aria-hidden
        />
      </button>

      {open && (
        <GlassSurface
          fallback="bg-surface-card backdrop-blur-xl"
          weight="overlay"
          /* Nudged right on a phone, where the button sits too far in for
             the panel to fit between it and the left edge. */
          className="absolute -right-10 top-[calc(100%+0.5rem)] z-50 w-56 overflow-hidden rounded-xl border border-line/[0.06] shadow-raised ring-1 ring-line/5 sm:right-0"
        >
          <div className="p-1.5">
            {available && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  start();
                }}
                className={ROW}
              >
                <Route className="h-4 w-4 shrink-0 text-ink-dim" aria-hidden />
                <span className="min-w-0">
                  <span className="block text-[13px] text-ink">Show me around</span>
                  <span className="block text-[11px] text-ink-dim">A quick tour of this page</span>
                </span>
              </button>
            )}
            <Link
              href="/learn"
              onClick={() => setOpen(false)}
              aria-current={pathname === "/learn" ? "page" : undefined}
              className={ROW}
            >
              <GraduationCap className="h-4 w-4 shrink-0 text-ink-dim" aria-hidden />
              <span className="min-w-0">
                <span className="block text-[13px] text-ink">Learn</span>
                <span className="block text-[11px] text-ink-dim">Guides to every feature</span>
              </span>
            </Link>
          </div>
        </GlassSurface>
      )}
    </div>
  );
}
