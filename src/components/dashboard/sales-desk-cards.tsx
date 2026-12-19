"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CalendarHeart, PiggyBank, Radar } from "lucide-react";

import { getDeskDashboardStatsAction } from "@/app/actions/desk-stats";
import { hasDesk, isDeskOrg } from "@/lib/desk/access-client";
import type { DeskDashboardStats } from "@/lib/desk/stats";
import { themeColor } from "@/lib/theme/colors";
import { cn } from "@/lib/utils/classnames";
import { CardEmpty, CardHeader, DashboardCard, MeterBar, StatBlock, StatusChip } from "./dashboard-card";

/* ------------------------------------------------------------------ */
/*  Sales desk on the dashboard                                        */
/*                                                                     */
/*  Three full cards from MiraiStack's sales desk: money goals, then   */
/*  prospects, then events. The figures are the desk's own             */
/*  (lib/desk/stats), and each card opens its section of the desk.     */
/*                                                                     */
/*  Only the desk's workspace sees them. Everyone else gets nothing:   */
/*  no cards, no gap, no request.                                      */
/* ------------------------------------------------------------------ */

const rand = (n: number) => "R" + Math.round(n || 0).toLocaleString("en-ZA").replace(/\s/g, " ");

const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const shortDate = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-ZA", { weekday: "short", day: "numeric", month: "short" });
};

/** With the year: goal deadlines can be years out. */
const longDate = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" });
};

/** Money lives under Accounting now; everything else is the sales desk's. */
const ACCOUNTING_SECTIONS = new Set(["money", "invoices", "receipts", "expenses", "accounts", "goals"]);

function OpenLink({ section, label }: { section: string; label: string }) {
  return (
    <Link
      href={`${ACCOUNTING_SECTIONS.has(section) ? "/accounting" : "/desk"}#${section}`}
      aria-label={label}
      title={label}
      className={cn(
        "-my-2 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-dim",
        "transition-colors duration-quick ease-spring hover:bg-surface-control hover:text-ink",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      )}
    >
      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
    </Link>
  );
}

/** A small figure under the headline: value over label, tabular. */
function Figure({ value, label, tone }: { value: React.ReactNode; label: string; tone?: "positive" | "critical" }) {
  return (
    <div className="min-w-0">
      <p
        className={cn(
          "text-[20px] font-light leading-none tracking-tight tabular-nums",
          tone === "positive" ? "text-orbit-green" : tone === "critical" ? "text-orbit-red" : "text-ink"
        )}
      >
        {value}
      </p>
      <p className="mt-2 text-[12px] leading-tight text-ink-dim">{label}</p>
    </div>
  );
}

/**
 * The shape all three cards share: headline figures on the left, the rows
 * behind them on the right. Stacked on a phone.
 */
function Split({ children, detail }: { children: React.ReactNode; detail: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-0">
      <div className="flex min-w-0 flex-col gap-6 lg:pr-10">{children}</div>
      <div className="min-w-0 border-t border-line/[0.06] pt-6 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">{detail}</div>
    </div>
  );
}

function ListTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="mb-4 text-[12px] font-normal text-ink-dim">{children}</h3>;
}

function More({ count }: { count: number }) {
  return count > 0 ? <p className="mt-4 text-[12px] text-ink-dim">+{count} more</p> : null;
}

const GOAL_STATUS = {
  done: { label: "Reached", text: "text-orbit-green", bar: themeColor.green },
  on: { label: "On track", text: "text-orbit-green", bar: themeColor.green },
  behind: { label: "Behind", text: "text-orbit-amber", bar: themeColor.amber },
  late: { label: "Past deadline", text: "text-orbit-red", bar: themeColor.red },
} as const;

function GoalsCard({ goals }: { goals: NonNullable<DeskDashboardStats["goals"]> }) {
  return (
    <DashboardCard interactive={false}>
      <CardHeader title="Money goals" icon={PiggyBank} action={<OpenLink section="goals" label="Open money goals" />} />
      {goals.active === 0 ? (
        <CardEmpty icon={PiggyBank} title="No money goals yet" hint="Set one in the sales desk and its progress shows here." />
      ) : (
        <Split
          detail={
            <>
              <ListTitle>By deadline</ListTitle>
              <ul className="space-y-5">
                {goals.items.map((g, i) => {
                  const status = GOAL_STATUS[g.status];
                  return (
                    <li key={`${g.title}-${i}`}>
                      <div className="flex items-baseline justify-between gap-4 text-[13px]">
                        <span className="truncate font-medium text-ink">{g.title}</span>
                        <span className="shrink-0 tabular-nums text-ink-muted">
                          {rand(g.saved)} of {rand(g.target)}
                        </span>
                      </div>
                      <MeterBar value={g.pct} color={status.bar} className="my-2" />
                      <div className="flex justify-between gap-4 text-[12px] text-ink-dim">
                        <span className={status.text}>{status.label}</span>
                        <span>{g.deadline ? longDate(g.deadline) : "No deadline"}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <More count={goals.active - goals.items.length} />
            </>
          }
        >
          <StatBlock value={rand(goals.saved)} label={`saved of ${rand(goals.target)}`} />
          <div className="space-y-2">
            <MeterBar value={goals.pct} color={themeColor.green} />
            <p className="text-right text-[12px] tabular-nums text-ink-muted">{Math.round(goals.pct)}% there</p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Figure value={rand(goals.toSave)} label="still to save" />
            <Figure
              value={`${goals.onTrack} of ${goals.active}`}
              label="goals on track"
              tone={goals.onTrack === goals.active ? "positive" : undefined}
            />
          </div>
          {goals.next && (
            <p className="text-[12px] text-ink-dim">
              Next deadline <span className="text-ink">{goals.next.title}</span>, {longDate(goals.next.deadline)}
            </p>
          )}
        </Split>
      )}
    </DashboardCard>
  );
}

function ProspectsCard({ prospects, home }: { prospects: DeskDashboardStats["prospects"]; home: boolean }) {
  const due = prospects.followUpsDue;
  const most = Math.max(1, ...prospects.stages.map((s) => s.count));
  return (
    <DashboardCard interactive={false}>
      <CardHeader
        title="Prospects"
        icon={Radar}
        action={
          <div className="flex items-center gap-2">
            <StatusChip label={due ? `${due} follow-up${due === 1 ? "" : "s"} due` : "Follow-ups clear"} tone={due ? "critical" : "positive"} />
            {/* With follow-ups waiting, go straight to the desk's Today queue to work them. */}
            <OpenLink section={due ? "today" : "pipeline"} label={due ? "Work today's follow-ups" : "Open the pipeline"} />
          </div>
        }
      />
      {prospects.leads === 0 && prospects.tendersApplied === 0 && due === 0 ? (
        <CardEmpty icon={Radar} title="No prospects yet" hint="Add or upload leads in the sales desk and the pipeline shows here." />
      ) : (
        <Split
          detail={
            <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
              <div className="min-w-0">
                <ListTitle>Where leads stand</ListTitle>
                <ul className="space-y-3">
                  {prospects.stages.map((s) => (
                    <li key={s.label}>
                      <div className="mb-1.5 flex justify-between gap-3 text-[13px]">
                        <span className="text-ink-muted">{s.label}</span>
                        <span className="tabular-nums text-ink">{s.count}</span>
                      </div>
                      <div className="h-1 overflow-hidden rounded-full bg-surface-hover" aria-hidden>
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${(s.count / most) * 100}%`,
                            backgroundColor: s.label === "Won" ? themeColor.green : themeColor.blue,
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="min-w-0">
                <ListTitle>Follow up now</ListTitle>
                {prospects.due.length ? (
                  <ul className="space-y-4">
                    {prospects.due.map((l, i) => (
                      <li key={`${l.name}-${i}`} className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-ink">{l.name}</p>
                        <p className="mt-1 truncate text-[12px] text-ink-dim">
                          {l.stage}, <span className="text-orbit-red">due {shortDate(l.next)}</span>
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[13px] text-ink-muted">Nobody is waiting on you.</p>
                )}
                <More count={due - prospects.due.length} />
              </div>
            </div>
          }
        >
          <StatBlock value={prospects.contacted} label={`leads contacted, of ${prospects.leads}`} />
          <div className="space-y-2">
            <MeterBar value={prospects.responseRate} color={themeColor.blue} />
            <p className="text-right text-[12px] tabular-nums text-ink-muted">
              {prospects.responded} responded, {prospects.responseRate}%
            </p>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-6">
            <Figure value={prospects.proposalsSent} label="proposals sent" />
            <Figure value={prospects.won} label={`won, ${rand(prospects.wonValue)}`} tone={prospects.won ? "positive" : undefined} />
            {home && <Figure value={prospects.tendersApplied} label="tenders applied for" />}
            {home && <Figure value={prospects.tendersWaiting} label="tenders waiting" />}
          </div>
        </Split>
      )}
    </DashboardCard>
  );
}

const BRAND_COLOR: Record<string, string> = { MiraiStack: themeColor.blue, FitSocial: themeColor.violet };

function EventsCard({ events }: { events: DeskDashboardStats["events"] }) {
  const brands = [
    { label: "MiraiStack networking", count: events.miraiNext60, color: BRAND_COLOR.MiraiStack },
    { label: "FitSocial sessions", count: events.fitSocialNext60, color: BRAND_COLOR.FitSocial },
  ];
  return (
    <DashboardCard interactive={false}>
      <CardHeader title="Events" icon={CalendarHeart} action={<OpenLink section="events" label="Open events" />} />
      <Split
        detail={
          <>
            <ListTitle>Next up</ListTitle>
            {events.upcoming.length ? (
              <ul className="divide-y divide-line/[0.06]">
                {events.upcoming.map((e, i) => (
                  <li key={`${e.title}-${e.date}-${i}`} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: BRAND_COLOR[e.brand] ?? themeColor.inkDim }}
                      aria-hidden
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-ink">{e.title}</p>
                      <p className="mt-1 truncate text-[12px] text-ink-dim">{[e.brand, e.venue].filter(Boolean).join(", ")}</p>
                    </div>
                    <p className="shrink-0 text-right text-[12px] tabular-nums text-ink-muted">
                      {shortDate(e.date)}
                      {e.time && <span className="mt-1 block text-ink-dim">{e.time}</span>}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-ink-muted">Nothing planned in the next 60 days.</p>
            )}
            <More count={events.soon - events.upcoming.length} />
          </>
        }
      >
        <StatBlock value={events.thisMonth} label="events this month" tone={events.thisMonth ? "default" : "idle"} />
        <div>
          <div className="flex h-1 w-full gap-0.5 overflow-hidden rounded-full bg-surface-hover" aria-hidden>
            {brands
              .filter((b) => b.count > 0)
              .map((b) => (
                <div key={b.label} className="h-full rounded-full" style={{ flexGrow: b.count, flexBasis: 0, backgroundColor: b.color }} />
              ))}
          </div>
          <ul className="mt-4 space-y-2">
            {brands.map((b) => (
              <li key={b.label} className="flex items-center gap-3 text-[13px]">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: b.color }} aria-hidden />
                <span className="flex-1 text-ink-muted">{b.label}</span>
                <span className="font-medium tabular-nums text-ink">{b.count}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[12px] text-ink-dim">Next 60 days</p>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Figure value={events.peopleMet} label="people met" />
          <Figure value={events.leadsFromEvents} label="leads from events" tone={events.leadsFromEvents ? "positive" : undefined} />
        </div>
      </Split>
    </DashboardCard>
  );
}

/**
 * The cards in reading order, given the figures. Desk employees have no goals
 * card. Money goals, events and tenders are MiraiStack's own desk views, so
 * every other workspace gets the prospects card alone.
 */
export function SalesDeskStack({ stats, home }: { stats: DeskDashboardStats; home: boolean }) {
  return (
    <>
      {home && stats.goals && <GoalsCard goals={stats.goals} />}
      <ProspectsCard prospects={stats.prospects} home={home} />
      {home && <EventsCard events={stats.events} />}
    </>
  );
}

/** Holds roughly a card's height while the figures load. */
function SkeletonCard() {
  return (
    <DashboardCard interactive={false}>
      <div className="h-3 w-24 rounded-full bg-surface-control" />
      <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20">
        <div>
          <div className="h-12 w-40 rounded-lg bg-surface-control" />
          <div className="mt-8 h-1 w-full rounded-full bg-surface-control" />
          <div className="mt-8 h-10 rounded-lg bg-surface-control" />
        </div>
        <div className="hidden space-y-6 lg:block">
          <div className="h-8 rounded-lg bg-surface-control" />
          <div className="h-8 rounded-lg bg-surface-control" />
          <div className="h-8 rounded-lg bg-surface-control" />
        </div>
      </div>
    </DashboardCard>
  );
}

export function SalesDeskCards({ orgId, refreshKey }: { orgId?: string; refreshKey?: number }) {
  const enabled = hasDesk(orgId);
  const home = isDeskOrg(orgId);
  const [stats, setStats] = useState<DeskDashboardStats | null>(null);
  // Why the figures failed, in words, or null. Shown on the dashboard so a
  // failure says what went wrong instead of only that something did.
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    getDeskDashboardStatsAction(localToday())
      .then((r) => {
        if (!live) return;
        if (r.success) {
          setStats(r.stats);
          setFailed(null);
        } else setFailed(r.error);
      })
      .catch((err: unknown) => {
        console.error("[Desk] Dashboard figures request failed:", err);
        if (live) setFailed(err instanceof Error ? err.message : String(err));
      });
    return () => {
      live = false;
    };
  }, [enabled, refreshKey]);

  if (!enabled) return null;

  return (
    <section aria-labelledby="sales-desk-heading" data-tour="sales-desk" className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-4 px-1">
        <h2 id="sales-desk-heading" className="text-[13px] font-medium text-ink-muted">
          Sales desk
        </h2>
        <Link href="/desk" className="text-[12px] text-ink-dim transition-colors duration-quick hover:text-ink">
          Open the desk
        </Link>
      </div>
      {failed ? (
        <p className="rounded-2xl bg-surface-sunken px-5 py-4 text-[13px] text-ink-dim ring-1 ring-inset ring-line/[0.06]">
          The sales desk figures could not load: <span className="text-ink-muted">{failed}</span>
        </p>
      ) : (
        <div className="flex flex-col gap-6 sm:gap-8">
          {stats ? (
            <SalesDeskStack stats={stats} home={home} />
          ) : (
            <>
              <SkeletonCard />
              {home && <SkeletonCard />}
              {home && <SkeletonCard />}
            </>
          )}
        </div>
      )}
    </section>
  );
}
