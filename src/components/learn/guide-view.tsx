"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Compass } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { usePreferences } from "@/hooks/use-preferences";
import { OrbitMark } from "@/components/brand/orbit-mark";
import { DashboardCard } from "@/components/dashboard/dashboard-card";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { AppHeader } from "@/components/nav/app-header";
import { OrbitLoader } from "@/components/brand/orbit-loader";
import { ScrollReveal } from "@/components/ui/scroll-reveal";
import { Button, buttonVariants } from "@/components/ui/button";
import { GuideScene } from "@/components/learn/guide-scene";
import { requestTour } from "@/components/tours/tour-provider";
import { guideBySlug, nextGuide, type GuideSection } from "@/lib/learn/guides";
import { cn } from "@/lib/utils/classnames";

/* ------------------------------------------------------------------ */
/*  One guide                                                          */
/*                                                                     */
/*  A reading page, so it is set like one: a single column at a        */
/*  comfortable measure, with hairlines instead of boxes. The drawing  */
/*  has no frame and fades into the real sky behind it. Glass is kept  */
/*  for the one thing worth lifting off the page, the habits.          */
/*                                                                     */
/*  On a wide screen the rail beside the text is a small orbit: the    */
/*  Signal satellite rides it to the section being read.               */
/* ------------------------------------------------------------------ */

const sectionId = (index: number) => `section-${index + 1}`;
const HABITS_ID = "habits";

function Section({ section, index }: { section: GuideSection; index: number }) {
  return (
    <section id={sectionId(index)} className="scroll-mt-28">
      <h2 className="mb-5 text-[clamp(1.5rem,2.6vw,1.875rem)] font-extralight tracking-tight text-ink-strong">{section.title}</h2>

      {section.intro && <p className="mb-6 text-[16px] font-light leading-[1.7] text-ink-muted">{section.intro}</p>}

      {section.steps && (
        <ol className="flex flex-col">
          {section.steps.map((step, i) => {
            const last = i === section.steps!.length - 1;
            return (
              <li key={step} className="relative flex gap-5 pb-6 last:pb-0">
                {!last && (
                  <span aria-hidden className="absolute bottom-1 left-[15px] top-9 w-px bg-gradient-to-b from-line/[0.2] to-line/[0.05]" />
                )}
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-mono text-[12px] tabular-nums text-ink ring-1 ring-inset ring-line/[0.18]">
                  {i + 1}
                </span>
                <p className="pt-[3px] text-[16px] font-light leading-[1.6] text-ink">{step}</p>
              </li>
            );
          })}
        </ol>
      )}

      {section.points && (
        <dl className="divide-y divide-line/[0.07] border-y border-line/[0.07]">
          {section.points.map((point) => (
            <div key={point.label} className="grid gap-1 py-4 sm:grid-cols-[170px_minmax(0,1fr)] sm:gap-6">
              <dt className="text-[15px] font-normal tracking-tight text-ink-strong">{point.label}</dt>
              <dd className="text-[15px] font-light leading-[1.6] text-ink-muted">{point.body}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

/** The rail. The satellite sits on the section nearest the top third of the screen. */
function OrbitRail({ items }: { items: { id: string; title: string }[] }) {
  const [active, setActive] = useState(0);
  const [marker, setMarker] = useState<number | null>(null);
  const list = useRef<HTMLOListElement>(null);

  // The last section whose top has passed a third of the way down the
  // screen, or the final one once the page has run out of scroll.
  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const line = window.innerHeight / 3;
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      let current = 0;
      items.forEach((item, i) => {
        const el = document.getElementById(item.id);
        if (el && el.getBoundingClientRect().top <= line) current = i;
      });
      setActive(atEnd ? items.length - 1 : current);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [items]);

  useEffect(() => {
    const el = list.current?.children[active] as HTMLElement | undefined;
    if (el) setMarker(el.offsetTop + el.offsetHeight / 2);
  }, [active]);

  return (
    <nav aria-label="In this guide" className="hidden lg:block">
      <div className="sticky top-28">
        <span aria-hidden className="absolute bottom-2 left-[3px] top-2 w-px bg-line/[0.1]" />
        {marker !== null && (
          <span
            aria-hidden
            className="absolute left-0 top-0 h-[7px] w-[7px] rounded-full bg-orbit-amber shadow-[0_0_10px_rgb(var(--orbit-amber)/0.7)] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none"
            style={{ transform: `translateY(${marker - 3.5}px)` }}
          />
        )}
        <ol ref={list} className="relative flex flex-col gap-1 pl-5">
          {items.map((item, i) => (
            <li key={item.id}>
              <a
                href={`#${item.id}`}
                aria-current={i === active ? "location" : undefined}
                className={cn(
                  "block rounded-lg py-1.5 text-[13px] font-light leading-snug transition-colors duration-300",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus",
                  i === active ? "text-ink-strong" : "text-ink-dim hover:text-ink"
                )}
              >
                {item.title}
              </a>
            </li>
          ))}
        </ol>
      </div>
    </nav>
  );
}

export function GuideView({ slug }: { slug: string }) {
  const router = useRouter();
  const { user, loading } = useAuth();
  const { preferences, update } = usePreferences();

  const guide = guideBySlug(slug);
  const readList = useMemo(() => preferences.guidesRead ?? [], [preferences.guidesRead]);
  const railItems = useMemo(
    () => [
      ...(guide?.sections ?? []).map((section, i) => ({ id: sectionId(i), title: section.title })),
      { id: HABITS_ID, title: "Get the most from it" },
    ],
    [guide]
  );

  if (!guide) return null;

  if (loading || !user) {
    return (
      <div className="flex min-h-[100dvh] w-full items-center justify-center bg-ground">
        <OrbitLoader />
      </div>
    );
  }

  const read = readList.includes(guide.slug);
  const following = nextGuide(guide.slug);
  const related = guide.related.map(guideBySlug).filter((g) => g !== undefined);

  const toggleRead = () => {
    void update({ guidesRead: read ? readList.filter((s) => s !== guide.slug) : [...readList, guide.slug] });
  };

  const walkThrough = () => {
    if (!guide.tourId) return;
    requestTour(guide.tourId);
    router.push(guide.href);
  };

  return (
    <DashboardShell className="min-h-screen bg-ground text-ink selection:bg-surface-hover selection:text-ink-strong">
      <AppHeader user={user} />

      <ScrollReveal>
        <Link
          href="/learn"
          aria-label="Back to all guides"
          title="All guides"
          className="mb-6 inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-muted transition-[color,background-color,transform] duration-quick ease-spring hover:bg-surface-control/50 hover:text-ink active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
        </Link>

        <header className="mb-20 grid items-center gap-6 lg:grid-cols-[1fr_1.15fr] lg:gap-10">
          <div>
            <h1 className="mb-5 text-balance text-[clamp(2.75rem,6vw,4.25rem)] font-extralight leading-[1.02] tracking-tighter text-ink-strong">
              {guide.title}
            </h1>
            <p className="max-w-md text-[17px] font-light leading-[1.6] text-ink-muted">{guide.summary}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              {guide.tourId && (
                <Button onClick={walkThrough}>
                  <Compass className="h-3.5 w-3.5" aria-hidden />
                  Walk me through it
                </Button>
              )}
              <Link href={guide.href} className={buttonVariants({ variant: guide.tourId ? "outline" : "default" })}>
                Open the page
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </div>
            <p className="mt-6 text-[13px] font-light text-ink-dim">
              {guide.minutes} minute read{guide.audience ? ` · ${guide.audience}` : ""}
            </p>
          </div>
          <GuideScene
            slug={guide.slug}
            className="block aspect-[16/10] w-full [mask-image:radial-gradient(ellipse_72%_78%_at_50%_50%,black_62%,transparent_100%)]"
          />
        </header>
      </ScrollReveal>

      <div className="lg:grid lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-16">
        <OrbitRail items={railItems} />

        <div className="flex min-w-0 max-w-2xl flex-col gap-16 pb-24">
          {guide.sections.map((section, i) => (
            <Section key={section.title} section={section} index={i} />
          ))}

          <section id={HABITS_ID} className="scroll-mt-28">
            <DashboardCard
              interactive={false}
              decoration={
                <div
                  aria-hidden
                  className="pointer-events-none absolute -bottom-[470px] -right-48 h-[560px] w-[560px] rounded-full border border-line/[0.14] shadow-[0_-14px_44px_-14px_rgb(var(--ink-strong)/0.22)]"
                />
              }
            >
              <h2 className="mb-6 flex items-center gap-3 text-[clamp(1.5rem,2.6vw,1.875rem)] font-extralight tracking-tight text-ink-strong">
                <OrbitMark className="h-7 w-7" />
                Get the most from it
              </h2>
              <ul className="flex flex-col gap-4 pb-6">
                {guide.habits.map((habit) => (
                  <li key={habit} className="flex gap-3.5 text-[15px] font-light leading-[1.6] text-ink">
                    <span aria-hidden className="mt-[10px] h-1 w-1 shrink-0 rounded-full bg-ink-muted" />
                    {habit}
                  </li>
                ))}
              </ul>
            </DashboardCard>
          </section>

          <div className="flex flex-col gap-10">
            <button
              type="button"
              onClick={toggleRead}
              aria-pressed={read}
              className={cn(
                "inline-flex h-11 items-center gap-2.5 self-start rounded-full px-5 text-[13px] ring-1 ring-inset",
                "transition-[color,background-color,transform] duration-quick ease-spring active:scale-[0.97]",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus",
                read ? "bg-ink text-on-ink ring-transparent" : "text-ink ring-line/[0.16] hover:bg-surface-control/50"
              )}
            >
              <Check className="h-3.5 w-3.5" aria-hidden />
              {read ? "Read" : "Mark as read"}
            </button>

            {following && (
              <Link
                href={`/learn/${following.slug}`}
                className="group flex items-center gap-5 border-t border-line/[0.08] pt-8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <span className="block w-32 shrink-0 overflow-hidden rounded-xl ring-1 ring-line/[0.08] sm:w-44">
                  <GuideScene slug={following.slug} className="block aspect-[16/10] w-full" />
                </span>
                <span className="min-w-0 flex-1 text-[clamp(1.25rem,2.4vw,1.625rem)] font-extralight tracking-tight text-ink-strong">
                  Next: {following.title}
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-ink-muted transition-transform duration-300 group-hover:translate-x-1" aria-hidden />
              </Link>
            )}

            {related.length > 0 && (
              <p className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[14px] font-light text-ink-dim">
                See also
                {related.map((g) => (
                  <Link
                    key={g.slug}
                    href={`/learn/${g.slug}`}
                    className="text-ink underline decoration-line/[0.25] underline-offset-4 transition-colors hover:decoration-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    {g.title}
                  </Link>
                ))}
              </p>
            )}
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
