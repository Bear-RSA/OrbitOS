"use client";

import { useId, type CSSProperties } from "react";
import { cn } from "@/lib/utils/classnames";

/* ------------------------------------------------------------------ */
/*  Orbit loader                                                       */
/*                                                                     */
/*  The full-screen wait between pages: the orbit mark, still, with    */
/*  its satellite flying the band. The planet and the band never move; */
/*  only the satellite says "working".                                 */
/*                                                                     */
/*  The band is a tilted circle seen at an angle, so the satellite     */
/*  runs it the way a real orbit reads: quick across the face, slow    */
/*  at the two ends where it turns towards or away from you, a touch   */
/*  bigger in front and smaller behind. On the far half it passes      */
/*  behind the planet — a mask cuts the planet's disc out of it, and   */
/*  the mask only switches on at the band's ends, outside the disc,    */
/*  so the switch never shows.                                         */
/*                                                                     */
/*  The flight is CSS transforms on plain HTML, not SMIL: SMIL runs on */
/*  the main thread, which is exactly what is busy while this shows,   */
/*  so on a phone the satellite used to stall and lurch. Two nested    */
/*  translates on a sine ease trace the ellipse at even steps of       */
/*  angle, and the compositor runs them however busy the page is.      */
/*                                                                     */
/*  The satellite is a bead of liquid glass: amber body, a hot         */
/*  specular point up and to the left, and a thin bright rim.          */
/*                                                                     */
/*  Small spinners inside buttons stay `ui/loader`; this is for a      */
/*  screen with nothing else on it.                                    */
/* ------------------------------------------------------------------ */

/** One lap, in ms. The CSS in globals.css (`.orbit-loader-*`) runs on it. */
const LAP_MS = 2400;

/* The band, matching orbit-mark: an ellipse at (50, 49), tilted -41°. */
const RX = 48;
const RY = 12.5;
/** Planet disc the satellite hides behind: outer ring plus half its stroke. */
const PLANET_R = 34 + 1.8;
const SAT_R = 5.2;

/* The SVG is 72% of the box and its viewBox is 108 units across from -4,
   so one unit is this share of the box. */
const UNIT = 0.72 / 108;
const at = (v: number) => `${(14 + (v + 4) * UNIT * 100).toFixed(3)}%`;

export function OrbitLoader({ size = 80, className }: { size?: number; className?: string }) {
  const id = `orbit-loader-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const u = size * UNIT; // px per SVG unit

  /* Flight geometry for the CSS. Everything is in px so the transforms
     stay plain translate/scale, which the compositor animates. */
  const flight = {
    "--ol-lap": `${LAP_MS}ms`,
    "--ol-rx": `${RX * u}px`,
    "--ol-ry": `${RY * u}px`,
    "--ol-bead": `${SAT_R * 2 * u}px`,
    "--ol-glow": `${2 * u}px`,
    "--ol-rim": `${Math.max(0.6 * u, 0.5)}px`,
  } as CSSProperties;

  /* The far half passes behind the planet: that lane has the disc cut out
     of it. The lanes swap at the band's two ends, which sit outside the
     disc, so the swap never shows. */
  const discHole = `radial-gradient(circle at ${at(50)} ${at(50)}, transparent ${PLANET_R * u}px, #000 ${PLANET_R * u + 0.5}px)`;

  const lane = (half: "front" | "back") => (
    <div
      className="orbit-loader-lane"
      data-half={half}
      style={half === "back" ? { WebkitMaskImage: discHole, maskImage: discHole } : undefined}
    >
      <div className="orbit-loader-band" style={{ left: at(50), top: at(49) }}>
        <div className="orbit-loader-x">
          <div className="orbit-loader-y">
            <span className="orbit-loader-bead" />
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div
      role="status"
      aria-label="Loading"
      className={cn("relative inline-flex shrink-0 items-center justify-center", className)}
      style={{ width: size, height: size, ...flight }}
    >
      <svg viewBox="-4 -4 108 108" fill="none" aria-hidden className="h-[72%] w-[72%] overflow-visible text-ink-strong">
        <defs>
          {/* Body: amber glass, clear-ish in the middle, deeper at the edge. */}
          <radialGradient id={`${id}-body`} cx="50%" cy="50%" r="50%" fx="38%" fy="34%">
            <stop offset="0%" stopColor="rgb(var(--orbit-amber))" stopOpacity={0.55} />
            <stop offset="70%" stopColor="rgb(var(--orbit-amber))" stopOpacity={0.9} />
            <stop offset="100%" stopColor="rgb(var(--orbit-amber))" stopOpacity={1} />
          </radialGradient>
          {/* Specular point, plus a faint caustic catching the lower right. */}
          <radialGradient id={`${id}-shine`} cx="34%" cy="30%" r="38%">
            <stop offset="0%" stopColor="#fff" stopOpacity={0.95} />
            <stop offset="45%" stopColor="#fff" stopOpacity={0.35} />
            <stop offset="100%" stopColor="#fff" stopOpacity={0} />
          </radialGradient>
        </defs>

        {/* The mark, without its satellite. Same geometry as orbit-mark. */}
        <g stroke="currentColor" strokeWidth={3.6} strokeLinecap="round">
          <circle cx="50" cy="50" r="34" />
          <circle cx="50" cy="50" r="23.5" />
          <ellipse cx="50" cy="49" rx={RX} ry={RY} transform="rotate(-41 50 49)" />
        </g>

        {/* Reduced motion: parked where the logo keeps it, breathing. */}
        <g
          transform="translate(74.5 25.5)"
          className="orbit-loader-parked"
          style={{ filter: "drop-shadow(0 0 2px rgb(var(--orbit-amber) / 0.55))" }}
        >
          <circle r={SAT_R} fill={`url(#${id}-body)`} />
          <circle r={SAT_R} fill={`url(#${id}-shine)`} />
          <circle r={SAT_R} fill="none" stroke="rgb(255 255 255 / 0.55)" strokeWidth={0.6} />
        </g>
      </svg>

      {/* The satellite in flight, as HTML over the SVG. */}
      <div aria-hidden className="orbit-loader-flight">
        {lane("front")}
        {lane("back")}
      </div>
    </div>
  );
}
