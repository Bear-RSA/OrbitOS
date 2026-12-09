"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { usePreferences } from "@/hooks/use-preferences";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { Tour, TourStep, tourFor } from "@/lib/tours/tours";
import { cn } from "@/lib/utils/classnames";

/* ------------------------------------------------------------------ */
/*  Tour Provider                                                      */
/*                                                                     */
/*  Runs the page tours in `lib/tours`. The first time somebody opens  */
/*  a page that has a tour, it starts by itself once the page has      */
/*  rendered something to point at; after that it waits for the help  */
/*  button in the header.                                              */
/*                                                                     */
/*  The step being explained is cut out of a dimmed screen and a card  */
/*  sits beside it. The page underneath is not clickable while a tour  */
/*  runs, so a stray click cannot navigate away mid-sentence.          */
/* ------------------------------------------------------------------ */

interface TourApi {
  /** True when the current page has a tour to replay. */
  available: boolean;
  start: () => void;
}

const TourContext = createContext<TourApi>({ available: false, start: () => {} });

export function useTour() {
  return useContext(TourContext);
}

const STORAGE_PREFIX = "orbitos.toursSeen.";
const REQUEST_KEY = "orbitos.tourRequested";

/** Asks for a tour on the next page, even if it has been seen. Used by the Learn guides. */
export function requestTour(id: string) {
  try {
    window.sessionStorage.setItem(REQUEST_KEY, id);
  } catch {
    // Without storage the guide still opens the page; the help button remains.
  }
}

function readRequest(): string | null {
  try {
    return window.sessionStorage.getItem(REQUEST_KEY);
  } catch {
    return null;
  }
}

function clearRequest() {
  try {
    window.sessionStorage.removeItem(REQUEST_KEY);
  } catch {
    // Nothing to clear.
  }
}
/** Space between the highlighted element and the edge of the cut-out. */
const PAD = 8;
const GUTTER = 16;
const CARD_WIDTH = 360;

function readLocalSeen(uid: string): string[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + uid);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
}

function writeLocalSeen(uid: string, ids: string[]) {
  try {
    window.localStorage.setItem(STORAGE_PREFIX + uid, JSON.stringify(ids));
  } catch {
    // Private windows can refuse storage; the profile copy still holds it.
  }
}

/** The element a step points at, if it is on screen and has a size. */
function findTarget(step: TourStep | undefined): HTMLElement | null {
  if (!step?.target) return null;
  let el: HTMLElement | null = null;
  try {
    el = document.querySelector<HTMLElement>(step.target);
  } catch {
    return null;
  }
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0 ? el : null;
}

/** A centred step always shows; a targeted one only when its target does. */
function canShow(step: TourStep | undefined): boolean {
  if (!step) return false;
  return !step.target || findTarget(step) !== null;
}

export function TourProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { preferences, update } = usePreferences();
  const pathname = usePathname();
  const tour = tourFor(pathname);
  const isOwner = user?.role === "OWNER";

  const [running, setRunning] = useState<{ tour: Tour; steps: TourStep[] } | null>(null);
  const [index, setIndex] = useState(0);

  const seen = useMemo(() => {
    if (!user) return new Set<string>();
    return new Set([...(preferences.toursSeen ?? []), ...readLocalSeen(user.id)]);
  }, [user, preferences.toursSeen]);

  const start = useCallback(() => {
    if (!tour) return;
    const steps = tour.steps.filter((step) => !step.when || step.when({ isOwner }));
    const first = steps.findIndex(canShow);
    if (first === -1) return;
    setIndex(first);
    setRunning({ tour, steps });
  }, [tour, isOwner]);

  const finish = useCallback(() => {
    if (!running || !user) {
      setRunning(null);
      return;
    }
    const id = running.tour.id;
    setRunning(null);
    if (seen.has(id)) return;
    const next = [...seen, id];
    writeLocalSeen(user.id, next);
    void update({ toursSeen: next });
  }, [running, user, seen, update]);

  // A tour belongs to its page. Navigating away ends it without marking
  // it seen, so it comes back next time.
  useEffect(() => {
    setRunning(null);
  }, [pathname]);

  /* First visit: wait for the page to render something the tour points
     at (pages show a loader first), then give it a beat to settle. */
  const autoStarted = useRef<string | null>(null);
  useEffect(() => {
    if (!tour || !user?.orgId || running) return;
    const requested = readRequest() === tour.id;
    if (!requested && seen.has(tour.id)) return;
    if (!requested && autoStarted.current === `${user.id}:${tour.id}`) return;

    let settle = 0;
    const startedAt = Date.now();
    const poll = window.setInterval(() => {
      const ready = tour.steps.some((step) => step.target && findTarget(step));
      if (ready) {
        window.clearInterval(poll);
        settle = window.setTimeout(() => {
          autoStarted.current = `${user.id}:${tour.id}`;
          if (requested) clearRequest();
          start();
        }, 700);
      } else if (Date.now() - startedAt > 15000) {
        window.clearInterval(poll);
        if (requested) clearRequest();
      }
    }, 300);
    return () => {
      window.clearInterval(poll);
      window.clearTimeout(settle);
    };
  }, [tour, user, running, seen, start]);

  const api = useMemo(() => ({ available: Boolean(tour), start }), [tour, start]);

  return (
    <TourContext.Provider value={api}>
      {children}
      {running && (
        <TourOverlay
          key={running.tour.id}
          steps={running.steps}
          index={index}
          onIndex={setIndex}
          onFinish={finish}
        />
      )}
    </TourContext.Provider>
  );
}


interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** How quickly the cut-out and card close the gap to where they're going. */
const GLIDE_MS = 110;
/** The card's words fade out, change, and fade back in over this long. */
const SWAP_MS = 140;
const CLOSE_MS = 220;

interface TourOverlayProps {
  steps: TourStep[];
  index: number;
  onIndex: (index: number) => void;
  onFinish: () => void;
}

function TourOverlay({ steps, index, onIndex, onFinish }: TourOverlayProps) {
  const reducedMotion = useReducedMotion();
  const holeRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  /* The card shows `shown`, which trails `index` by one fade: the words
     go out, the cut-out and card glide to the next step, and the new
     words come in as they arrive. */
  const [shown, setShown] = useState(index);
  const [swapping, setSwapping] = useState(false);
  const [entered, setEntered] = useState(false);
  const [closing, setClosing] = useState(false);

  const close = useCallback(() => {
    setClosing(true);
    window.setTimeout(onFinish, reducedMotion ? 0 : CLOSE_MS);
  }, [onFinish, reducedMotion]);

  // Fade the whole overlay in on the frame after it mounts.
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setEntered(true));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (index === shown) return;
    if (reducedMotion) {
      setShown(index);
      return;
    }
    setSwapping(true);
    const timer = window.setTimeout(() => {
      setShown(index);
      setSwapping(false);
    }, SWAP_MS);
    return () => window.clearTimeout(timer);
  }, [index, shown, reducedMotion]);

  const step = steps[shown];

  // Steps are re-checked as the tour moves, so one whose target appears
  // late (a card that loads after the tour began) is not lost.
  const visible = steps.map((s, i) => (i === shown ? true : canShow(s)));
  const position = visible.slice(0, shown + 1).filter(Boolean).length;
  const total = visible.filter(Boolean).length;
  const isLast = !visible.slice(shown + 1).some(Boolean);
  const isFirst = !visible.slice(0, shown).some(Boolean);

  const go = useCallback(
    (direction: 1 | -1) => {
      if (closing) return;
      let next = index + direction;
      while (next >= 0 && next < steps.length && !canShow(steps[next])) next += direction;
      if (next >= steps.length) close();
      else if (next >= 0) onIndex(next);
    },
    [index, steps, onIndex, close, closing]
  );

  // Bring the next step into view as soon as it is chosen, so the scroll
  // and the glide happen together. The header hides on scroll down, so a
  // step in the header goes to the top of the page instead.
  useEffect(() => {
    const el = findTarget(steps[index]);
    if (!el) return;
    const behavior: ScrollBehavior = reducedMotion ? "auto" : "smooth";
    if (el.closest('[role="banner"]')) window.scrollTo({ top: 0, behavior });
    else el.scrollIntoView({ block: "center", inline: "nearest", behavior });
  }, [steps, index, reducedMotion]);

  /* One animation loop for the whole tour. Positions are kept in page
     coordinates, so while the page scrolls the cut-out stays locked to
     its target instead of trailing behind it; only a change of step
     makes it travel. Each frame closes a fixed share of the gap, which
     eases out naturally and never restarts mid-flight the way a CSS
     transition does when its end point keeps moving. Styles are written
     straight to the DOM, so sixty frames a second cost no renders. */
  const targetStep = useRef(steps[index]);
  targetStep.current = steps[index];
  useEffect(() => {
    let frame = 0;
    let last = 0;
    let hole: Box | null = null;
    let ring = 0;
    let card: { top: number; left: number } | null = null;

    const tick = (now: number) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const sx = window.scrollX;
      const sy = window.scrollY;
      const r = findTarget(targetStep.current)?.getBoundingClientRect();

      // A centred step shrinks the cut-out to a point in the middle of the
      // screen, so the dimmer closes over the page rather than blinking.
      const holeTarget: Box = r
        ? { top: r.top - PAD + sy, left: r.left - PAD + sx, width: r.width + PAD * 2, height: r.height + PAD * 2 }
        : { top: vh / 2 + sy, left: vw / 2 + sx, width: 0, height: 0 };
      const ringTarget = r ? 1 : 0;

      const width = Math.min(CARD_WIDTH, vw - GUTTER * 2);
      const cardHeight = cardRef.current?.offsetHeight ?? 0;
      let top: number;
      let left: number;
      if (!r) {
        top = Math.max(GUTTER, (vh - cardHeight) / 2);
        left = (vw - width) / 2;
      } else {
        // Below the target if it fits, above if that fits, otherwise docked
        // to whichever edge the target is furthest from. Phones always
        // dock: beside a full-width target there is no room.
        const hTop = r.top - PAD;
        const hBottom = r.bottom + PAD;
        const below = hBottom + 12;
        const above = hTop - 12 - cardHeight;
        const phone = vw < 640;
        left = phone
          ? (vw - width) / 2
          : Math.min(Math.max(GUTTER, r.left + r.width / 2 - width / 2), vw - width - GUTTER);
        if (!phone && below + cardHeight <= vh - GUTTER) top = below;
        else if (!phone && above >= GUTTER) top = above;
        else if ((hTop + hBottom) / 2 < vh / 2) top = vh - cardHeight - GUTTER;
        else top = GUTTER;
      }
      const cardTarget = { top: top + sy, left: left + sx };

      if (!hole || !card || reducedMotion) {
        hole = holeTarget;
        ring = ringTarget;
        card = cardTarget;
      } else {
        const k = 1 - Math.exp(-Math.min(now - last, 64) / GLIDE_MS);
        const ease = (from: number, to: number) => (Math.abs(to - from) < 0.25 ? to : from + (to - from) * k);
        hole = {
          top: ease(hole.top, holeTarget.top),
          left: ease(hole.left, holeTarget.left),
          width: ease(hole.width, holeTarget.width),
          height: ease(hole.height, holeTarget.height),
        };
        ring = ease(ring, ringTarget);
        card = { top: ease(card.top, cardTarget.top), left: ease(card.left, cardTarget.left) };
      }
      last = now;

      const holeEl = holeRef.current;
      if (holeEl) {
        holeEl.style.transform = `translate3d(${hole.left - sx}px, ${hole.top - sy}px, 0)`;
        holeEl.style.width = `${hole.width}px`;
        holeEl.style.height = `${hole.height}px`;
        holeEl.style.borderRadius = `${Math.min(16, hole.width / 2, hole.height / 2)}px`;
        holeEl.style.setProperty("--ring", String(ring));
      }
      const cardEl = cardRef.current;
      if (cardEl) {
        cardEl.style.transform = `translate3d(${card.left - sx}px, ${card.top - sy}px, 0)`;
        cardEl.style.width = `${width}px`;
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [reducedMotion]);

  // Focus the card each step so the keyboard and screen readers follow.
  useEffect(() => {
    cardRef.current?.focus({ preventScroll: true });
  }, [shown]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      else if (event.key === "ArrowRight") go(1);
      else if (event.key === "ArrowLeft") go(-1);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, close]);

  if (!step) return null;

  const open = entered && !closing;

  return createPortal(
    <div
      className={cn(
        "fixed inset-0 z-[100]",
        !reducedMotion && "transition-opacity duration-200 ease-out",
        open ? "opacity-100" : "opacity-0"
      )}
      aria-live="polite"
    >
      {/* Swallows clicks on the page while the tour runs. */}
      <div className="absolute inset-0" onClick={(event) => event.stopPropagation()} />

      {/* The cut-out. Its outer shadow is the dimmer; the ring fades away
          when a step has nothing to point at. */}
      <div
        ref={holeRef}
        aria-hidden
        className="pointer-events-none fixed left-0 top-0 will-change-transform"
        style={{
          boxShadow:
            "0 0 0 2px rgb(var(--ink-strong) / calc(0.7 * var(--ring, 1))), 0 0 0 9999px rgb(var(--scrim) / 0.6)",
        }}
      />

      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        tabIndex={-1}
        className="material-fog-modal fixed left-0 top-0 overflow-hidden rounded-3xl text-ink shadow-overlay outline-none ring-1 ring-inset ring-line/[0.1] will-change-transform [--fog-alpha:0.72]"
      >
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sheen/[0.14] to-transparent" />
        {/* The words fade on an inner box: the outer one's transform belongs to the glide. */}
        <div
          className={cn(
            "flex flex-col gap-3 p-6",
            !reducedMotion && "transition-[opacity,transform] duration-150 ease-out",
            swapping || !open ? "translate-y-1 opacity-0" : "translate-y-0 opacity-100"
          )}
        >
          <div className="flex items-start justify-between gap-4">
            <h2 id="tour-title" className="text-[20px] font-extralight leading-tight tracking-tight text-ink-strong">
              {step.title}
            </h2>
            <button
              type="button"
              onClick={close}
              aria-label="Close tour"
              title="Close tour"
              className="-mr-1.5 -mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface-control hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          </div>
          <p id="tour-body" className="text-[14px] font-light leading-relaxed text-ink-muted">
            {step.body}
          </p>
          <div className="mt-2 flex items-center justify-between gap-5">
            {/* Progress is a small orbit: the Signal satellite rides the line to the end. */}
            <div role="img" aria-label={`Step ${position} of ${total}`} className="relative h-px min-w-0 flex-1 bg-line/[0.14]">
              <span
                aria-hidden
                className={cn("absolute inset-y-0 left-0 bg-ink-muted", !reducedMotion && "transition-[width] duration-300 ease-out")}
                style={{ width: `${(position / total) * 100}%` }}
              />
              <span
                aria-hidden
                className={cn(
                  "absolute top-1/2 h-[7px] w-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-orbit-amber shadow-[0_0_10px_rgb(var(--orbit-amber)/0.7)]",
                  !reducedMotion && "transition-[left] duration-300 ease-out"
                )}
                style={{ left: `${(position / total) * 100}%` }}
              />
            </div>
            <div className="flex items-center gap-2">
              {!isFirst && (
                <button
                  type="button"
                  onClick={() => go(-1)}
                  aria-label="Previous step"
                  title="Previous"
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-control text-ink-muted transition-[color,background-color,transform] duration-quick ease-spring hover:bg-surface-hover hover:text-ink active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden />
                </button>
              )}
              <button
                type="button"
                onClick={() => go(1)}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-ink px-4 text-[13px] font-medium text-on-ink transition-[background-color,transform] duration-quick ease-spring hover:bg-ink-strong active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-base"
              >
                {isLast ? "Done" : "Next"}
                {!isLast && <ArrowRight className="h-3.5 w-3.5" aria-hidden />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
