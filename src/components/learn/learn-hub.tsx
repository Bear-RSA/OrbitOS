"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Check, Search, X } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { usePreferences } from "@/hooks/use-preferences";
import { DashboardCard } from "@/components/dashboard/dashboard-card";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { AppHeader } from "@/components/nav/app-header";
import { OrbitLoader } from "@/components/brand/orbit-loader";
import { ScrollReveal } from "@/components/ui/scroll-reveal";
import { GuideScene } from "@/components/learn/guide-scene";
import { GUIDES, TRACKS, guidesInTrack, type Guide } from "@/lib/learn/guides";
import { cn } from "@/lib/utils/classnames";

/* ------------------------------------------------------------------ */
/*  Learn                                                              */
/*                                                                     */
/*  The page opens on an orbit: every guide is a stop on one arc, the  */
/*  ones you've read are lit, and the Signal satellite waits at the    */
/*  next. Below it each section leads with one large drawing and lists */
/*  the rest, alternating sides, so the page has a rhythm rather than  */
/*  seventeen equal boxes.                                             */
/* ------------------------------------------------------------------ */

function matches(guide: Guide, query: string): boolean {
  const text = [
    guide.title,
    guide.summary,
    ...guide.habits,
    ...guide.sections.flatMap((s) => [s.title, s.intro ?? "", ...(s.steps ?? []), ...(s.points ?? []).map((p) => `${p.label} ${p.body}`)]),
  ]
    .join(" ")
    .toLowerCase();
  return query.split(/\s+/).every((word) => text.includes(word));
}

/* The arc, as a share of its box: a circle through both bottom corners. */
const SAGITTA = 0.8;
const ARC_PATH = "M 0 100 Q 500 -60 1000 100";

/** Where a point at `t` (0 to 1) sits on the arc, in percent of the box. */
function arcPoint(t: number) {
  const inset = 0.035 + t * 0.93;
  return { left: inset * 100, top: 100 - SAGITTA * 100 * 4 * inset * (1 - inset) };
}

function OrbitPath({ read }: { read: Set<string> }) {
  const nextIndex = GUIDES.findIndex((guide) => !read.has(guide.slug));
  const reached = nextIndex === -1 ? 1 : 0.035 + (nextIndex / (GUIDES.length - 1)) * 0.93;

  return (
    <div className="relative mb-12 mt-4 h-20 sm:h-28">
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden className="absolute inset-0 h-full w-full overflow-visible">
        <path d={ARC_PATH} fill="none" className="stroke-line/[0.14]" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <path
          d={ARC_PATH}
          fill="none"
          pathLength={1}
          strokeDasharray={`${reached} 1`}
          className="stroke-ink-strong/70 transition-[stroke-dasharray] duration-700 ease-out"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <ol>
        {GUIDES.map((guide, i) => {
          const { left, top } = arcPoint(i / (GUIDES.length - 1));
          const isNext = i === nextIndex;
          const isRead = read.has(guide.slug);
          return (
            <li key={guide.slug} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${left}%`, top: `${top}%` }}>
              <Link
                href={`/learn/${guide.slug}`}
                aria-label={`${guide.title}${isRead ? ", read" : ""}`}
                className="group relative flex h-5 w-5 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <span
                  aria-hidden
                  className={cn(
                    "block rounded-full transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-150",
                    isNext && "h-2.5 w-2.5 bg-orbit-amber shadow-[0_0_14px_rgb(var(--orbit-amber)/0.8)]",
                    !isNext && isRead && "h-1.5 w-1.5 bg-ink-strong",
                    !isNext && !isRead && "h-1.5 w-1.5 bg-ground ring-1 ring-ink-dim"
                  )}
                />
                <span
                  aria-hidden
                  className="pointer-events-none absolute top-full mt-1.5 hidden whitespace-nowrap text-[12px] font-light text-ink opacity-0 transition-opacity duration-200 group-hover:opacity-100 sm:block"
                >
                  {guide.title}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Meta({ guide, read }: { guide: Guide; read: boolean }) {
  return (
    <span className="flex items-center gap-2 text-[12px] font-light text-ink-dim">
      {guide.minutes} min{guide.audience ? ` · ${guide.audience}` : ""}
      {read && <Check className="h-3 w-3 text-ink" aria-label="Read" />}
    </span>
  );
}

function LeadGuide({ guide, read }: { guide: Guide; read: boolean }) {
  return (
    <Link
      href={`/learn/${guide.slug}`}
      className={cn(
        "group block rounded-3xl transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1 active:scale-[0.99]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-base"
      )}
    >
      <DashboardCard className="!p-0">
        <GuideScene slug={guide.slug} className="block aspect-[16/10] w-full [mask-image:linear-gradient(to_bottom,black_82%,transparent)]" />
        <span className="-mt-2 flex flex-col gap-1.5 p-6 pt-0">
          <span className="text-[20px] font-light tracking-tight text-ink-strong">{guide.title}</span>
          <span className="text-[14px] font-light leading-relaxed text-ink-muted">{guide.summary}</span>
          <span className="mt-2">
            <Meta guide={guide} read={read} />
          </span>
        </span>
      </DashboardCard>
    </Link>
  );
}

function GuideRow({ guide, read }: { guide: Guide; read: boolean }) {
  return (
    <Link
      href={`/learn/${guide.slug}`}
      className={cn(
        "group flex items-center gap-4 rounded-2xl py-4 transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      )}
    >
      <span className="block w-28 shrink-0 overflow-hidden rounded-xl ring-1 ring-line/[0.08] transition-[box-shadow] duration-300 group-hover:ring-line/[0.2]">
        <GuideScene slug={guide.slug} className="block aspect-[16/10] w-full" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-[16px] font-normal tracking-tight text-ink-strong">{guide.title}</span>
        <span className="line-clamp-2 text-[13px] font-light leading-snug text-ink-muted">{guide.summary}</span>
        <Meta guide={guide} read={read} />
      </span>
      <ArrowRight className="h-4 w-4 shrink-0 text-ink-dim transition-[transform,color] duration-300 group-hover:translate-x-1 group-hover:text-ink" aria-hidden />
    </Link>
  );
}

export function LearnHub() {
  const { user, loading } = useAuth();
  const { preferences } = usePreferences();
  const [query, setQuery] = useState("");

  const readSet = useMemo(() => new Set(preferences.guidesRead ?? []), [preferences.guidesRead]);
  const readCount = GUIDES.filter((guide) => readSet.has(guide.slug)).length;
  const next = GUIDES.find((guide) => !readSet.has(guide.slug));

  const trimmed = query.trim().toLowerCase();
  const results = useMemo(() => (trimmed ? GUIDES.filter((guide) => matches(guide, trimmed)) : []), [trimmed]);

  if (loading || !user) {
    return (
      <div className="flex min-h-[100dvh] w-full items-center justify-center bg-ground">
        <OrbitLoader />
      </div>
    );
  }

  return (
    <DashboardShell className="min-h-screen bg-ground text-ink selection:bg-surface-hover selection:text-ink-strong">
      <AppHeader user={user} />

      <ScrollReveal>
        <OrbitPath read={readSet} />

        <div className="mx-auto mb-24 flex max-w-xl flex-col items-center text-center">
          <h1 className="mb-4 text-[clamp(3rem,7vw,4.75rem)] font-extralight leading-none tracking-tighter text-ink-strong">Learn</h1>
          <p className="mb-8 text-balance text-[16px] font-light leading-relaxed text-ink-muted">
            Step-by-step guides for every page and feature, with the habits that get the most out of OrbitOS.
          </p>

          <div className="relative w-full">
            <Search className="pointer-events-none absolute left-5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-dim" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="How do I..."
              aria-label="Search the guides"
              className="material-fog h-12 w-full rounded-full pl-12 pr-12 text-[16px] font-light text-ink ring-1 ring-inset ring-line/[0.1] transition-shadow placeholder:text-ink-dim focus:outline-none focus:ring-2 focus:ring-focus sm:text-[14px] [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface-control hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            )}
          </div>

          {!trimmed && (
            <p className="mt-6 text-[13px] font-light tabular-nums text-ink-dim">
              {readCount} of {GUIDES.length} read
              {next && (
                <>
                  {" · "}
                  <Link
                    href={`/learn/${next.slug}`}
                    className="text-ink underline decoration-line/[0.25] underline-offset-4 transition-colors hover:decoration-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    Continue with {next.title}
                  </Link>
                </>
              )}
            </p>
          )}
        </div>
      </ScrollReveal>

      {trimmed ? (
        <section aria-label="Search results" className="pb-24">
          {results.length === 0 ? (
            <p className="py-16 text-center text-[14px] font-light text-ink-muted">No guide mentions that. Try a simpler word, like &quot;meeting&quot;.</p>
          ) : (
            <div className="grid gap-x-12 divide-y divide-line/[0.07] md:grid-cols-2 md:divide-y-0">
              {results.map((guide) => (
                <GuideRow key={guide.slug} guide={guide} read={readSet.has(guide.slug)} />
              ))}
            </div>
          )}
        </section>
      ) : (
        <div className="flex flex-col gap-24 pb-24">
          {TRACKS.map((track, index) => {
            const [lead, ...rest] = guidesInTrack(track.id);
            const mirrored = index % 2 === 1;
            return (
              <section key={track.id} aria-labelledby={`track-${track.id}`}>
                <div className={cn("grid items-center gap-8 lg:gap-14", mirrored ? "lg:grid-cols-[1fr_1.2fr]" : "lg:grid-cols-[1.2fr_1fr]")}>
                  <div className={cn(mirrored && "lg:order-2")}>
                    <LeadGuide guide={lead} read={readSet.has(lead.slug)} />
                  </div>
                  <div>
                    <h2 id={`track-${track.id}`} className="text-[clamp(1.75rem,3.2vw,2.5rem)] font-extralight leading-tight tracking-tight text-ink-strong">
                      {track.title}
                    </h2>
                    <p className="mt-2 text-[15px] font-light leading-relaxed text-ink-muted">{track.blurb}</p>
                    <div className="mt-6 divide-y divide-line/[0.07] border-t border-line/[0.07]">
                      {rest.map((guide) => (
                        <GuideRow key={guide.slug} guide={guide} read={readSet.has(guide.slug)} />
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </DashboardShell>
  );
}
