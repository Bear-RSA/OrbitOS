"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Crown,
  Flame,
  LayoutGrid,
  Network,
  RefreshCw,
  Search,
  UserMinus,
  UsersRound,
  X,
} from "lucide-react";
import { ScrollReveal } from "@/components/ui/scroll-reveal";
import { InteractiveCard } from "@/components/ui/interactive-card";
import { UserAvatar } from "@/components/ui/user-avatar";
import { GlassSurface } from "@/components/ui/glass-surface";
import { OrgChartMirror } from "@/components/teams/org-chart-mirror";
import { DepartmentIcon, tintStyle } from "@/components/ui/department-glass";
import { WORKLOAD_STATUS } from "@/components/teams/workload-status";
import type { ChartDepartment, OrgChart } from "@/app/actions/org-chart";
import type { TeamStructure } from "@/app/actions/team-structure";
import type { DepartmentTint } from "@/lib/members/department-tint";
import { RANK_LABEL, rankLevel, type Rank } from "@/lib/members/rank";
import { memberDisplayName } from "@/lib/members/profile";
import {
  presenceLabel,
  presenceTone,
  statusMessageOf,
  type Presence,
} from "@/lib/members/presence";
import { cn } from "@/lib/utils/classnames";
import type { Member } from "@/types/member";
import type { MemberWorkload } from "@/types/dashboard";

/* ------------------------------------------------------------------ */
/*  Teams — what the page draws                                        */
/*                                                                     */
/*  Everything the Teams page shows, from data the page has already    */
/*  gathered. Split from the page so the look can change without       */
/*  touching how the roster is read, and so it can be drawn with        */
/*  sample data while it is being designed.                            */
/*                                                                     */
/*  The roster is grouped by team. A flat grid of identical cards made */
/*  the workspace read as a list of accounts; grouped under each       */
/*  department's own colour and head, it reads as the organisation it  */
/*  is. The colour lives on the section now, not on every card, which  */
/*  is what lets the cards themselves be quiet.                        */
/* ------------------------------------------------------------------ */

const statusConfig = WORKLOAD_STATUS;

export type TeamView = "roster" | "tree";

const VIEWS = [
  { id: "roster", icon: LayoutGrid, label: "People" },
  { id: "tree", icon: Network, label: "Org chart" },
] as const;

export interface OperatorFocus {
  projectName: string;
  percent: number;
  done: number;
  total: number;
}

type RosterEntry = { workload: MemberWorkload; focus: OperatorFocus | null };

type Filter = "everyone" | "online" | "attention";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "everyone", label: "Everyone" },
  { id: "online", label: "Online now" },
  { id: "attention", label: "Needs attention" },
];

/** Overloaded or heavy — the two loads worth a manager's look. */
const strained = (entry: RosterEntry) =>
  entry.workload.status === "needs-attention" || entry.workload.status === "heavy";

export interface TeamsViewProps {
  user: { id: string };
  view: TeamView;
  setView: (view: TeamView) => void;
  roster: RosterEntry[];
  totals: { active: number; overdue: number; wins: number; saturation: number; unassigned: number };
  isOwner: boolean;
  isInternalManagement: boolean;
  canManagePeople: boolean;
  removableCount: number;
  revokeMode: boolean;
  setRevokeMode: (on: boolean) => void;
  messageError: string | null;
  setMessageError: (error: string | null) => void;
  loadError: boolean;
  refresh: () => void;
  refreshing: boolean;
  onlyViewer: boolean;
  structure: TeamStructure | null;
  chart: OrgChart | null;
  memberById: ReadonlyMap<string, Member>;
  presenceByUid: ReadonlyMap<string, Presence>;
  rankOfMember: (member: Member) => Rank;
  tintByPerson: ReadonlyMap<string, DepartmentTint>;
  internalManagementIds: ReadonlySet<string>;
  setProfileUid: (uid: string | null) => void;
  setManageUid: (uid: string | null) => void;
  setMemberToRemove: (uid: string | null) => void;
}

export function TeamsView(props: TeamsViewProps) {
  const {
    view,
    setView,
    roster,
    totals,
    isOwner,
    isInternalManagement,
    removableCount,
    revokeMode,
    setRevokeMode,
    messageError,
    setMessageError,
    loadError,
    refresh,
    refreshing,
    onlyViewer,
    structure,
    chart,
    presenceByUid,
  } = props;

  const online = roster.filter(
    (entry) => (presenceByUid.get(entry.workload.member.id) ?? "offline") !== "offline"
  );
  const departmentCount = structure?.departments.length ?? chart?.departments.length ?? 0;
  const overloaded = roster.filter(strained).length;

  return (
    <>
      {/* ── Header ──────────────────────────────────────────────── */}
      <ScrollReveal>
        <header
          data-tour="team-header"
          className="mb-8 flex flex-col gap-6 pt-2 sm:flex-row sm:items-end sm:justify-between"
        >
          <div className="min-w-0">
            <h1 className="text-5xl font-light tracking-tighter text-ink">Team</h1>
            <p className="mt-3 text-[14px] font-light text-ink-muted">
              {roster.length} {roster.length === 1 ? "person" : "people"}
              {departmentCount > 0 && (
                <>
                  {" · "}
                  {departmentCount} {departmentCount === 1 ? "team" : "teams"}
                </>
              )}
              {" · "}
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-orbit-green" aria-hidden />
                {online.length} online now
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isOwner && removableCount > 0 && view === "roster" && (
              <button
                type="button"
                data-tour="team-remove"
                onClick={() => setRevokeMode(!revokeMode)}
                className={cn(
                  "flex h-9 items-center gap-2 rounded-lg px-3.5 text-[12px] transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus",
                  revokeMode
                    ? "bg-orbit-red/12 text-orbit-red ring-1 ring-inset ring-orbit-red/25 hover:bg-orbit-red/20"
                    : "text-ink-muted hover:bg-surface-hover hover:text-ink"
                )}
              >
                <UserMinus className="h-3.5 w-3.5" aria-hidden />
                {revokeMode ? "Done removing" : "Remove members"}
              </button>
            )}

            {/* Same shape as the project view switcher, so a switch reads as one. */}
            <div
              role="tablist"
              aria-label="Team views"
              className="inline-flex items-center gap-1 rounded-xl bg-surface-card p-1 ring-1 ring-inset ring-line/[0.06]"
            >
              {VIEWS.map(({ id, icon: Icon, label }) => {
                const active = view === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setView(id)}
                    className={cn(
                      "flex items-center gap-2 rounded-lg px-3 py-1.5 text-[12px]",
                      "transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus",
                      active
                        ? "bg-surface-hover text-ink shadow-card ring-1 ring-inset ring-line/[0.09]"
                        : "text-ink-dim hover:bg-surface-raised hover:text-ink-muted"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </header>
      </ScrollReveal>

      {messageError && (
        <GlassSurface
          fallback="material-fog [--fog-base:var(--surface-sunken)]"
          tint="surface-sunken"
          className="mb-8 flex items-start justify-between gap-4 rounded-2xl px-6 py-4 ring-1 ring-inset ring-orbit-amber/20"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-orbit-amber" aria-hidden />
            <p className="text-[13px] font-light text-ink-muted">{messageError}</p>
          </div>
          <button
            type="button"
            onClick={() => setMessageError(null)}
            aria-label="Dismiss"
            className="shrink-0 rounded-full p-1 text-ink-faint transition-colors hover:text-ink"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </GlassSurface>
      )}

      {loadError ? (
        <GlassSurface
          fallback="material-fog [--fog-base:var(--surface-sunken)]"
          tint="surface-sunken"
          className="mb-32 flex flex-col items-start gap-5 rounded-3xl border border-line/[0.06] p-8 shadow-raised ring-1 ring-line/5"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 text-orbit-amber" aria-hidden />
            <span className="text-[12px] text-ink-dim">Couldn&apos;t load the team</span>
          </div>
          <div className="space-y-2">
            <p className="text-[15px] font-medium text-ink">Could not load your team.</p>
            <p className="max-w-prose text-[13px] font-light leading-relaxed text-ink-muted">
              Nothing has been lost, the page just couldn&apos;t read it. Try again in a moment.
            </p>
          </div>
          <button
            type="button"
            onClick={refresh}
            disabled={refreshing}
            className="inline-flex h-10 items-center gap-2.5 rounded-lg bg-surface-control px-5 text-[13px] font-medium tracking-tight text-ink transition-colors hover:bg-surface-hover disabled:opacity-50"
          >
            <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
            Try again
          </button>
        </GlassSurface>
      ) : roster.length === 0 ? (
        <EmptyTeam isInternalManagement={isInternalManagement} className="mb-32" />
      ) : (
        <>
          {/* ── At a glance ──────────────────────────────────────── */}
          <ScrollReveal delay={60}>
            <dl className="mb-10 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Glance
                icon={UsersRound}
                label="Online now"
                value={online.length}
                detail={`of ${roster.length} ${roster.length === 1 ? "person" : "people"}`}
                tone="text-orbit-green"
                faces={online.slice(0, 4).map((e) => e.workload.member)}
              />
              <Glance
                icon={Flame}
                label="Overloaded"
                value={overloaded}
                detail={overloaded === 0 ? "Everyone has room" : `${totals.saturation}% of the team`}
                tone={overloaded > 0 ? "text-orbit-amber" : "text-ink-dim"}
              />
              <Glance
                icon={Clock}
                label="Overdue tasks"
                value={totals.overdue}
                detail={`${totals.active} open · ${totals.unassigned} unassigned`}
                tone={totals.overdue > 0 ? "text-orbit-red" : "text-ink-dim"}
              />
              <Glance
                icon={CheckCircle2}
                label="Done this week"
                value={totals.wins}
                detail={totals.wins === 1 ? "task closed" : "tasks closed"}
                tone={totals.wins > 0 ? "text-orbit-green" : "text-ink-dim"}
              />
            </dl>
          </ScrollReveal>

          {/* A new workspace is just the viewer. Their own card still
              shows; this says where everyone else will appear. */}
          {onlyViewer && (
            <EmptyTeam isInternalManagement={isInternalManagement} className="mb-10" />
          )}

          <div data-tour="team-body">
            {view === "tree" ? <OrgChartSection {...props} /> : <RosterSection {...props} />}
          </div>
        </>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  At a glance                                                        */
/* ------------------------------------------------------------------ */

function Glance({
  icon: Icon,
  label,
  value,
  detail,
  tone,
  faces,
}: {
  icon: typeof Clock;
  label: string;
  value: number;
  detail: string;
  tone: string;
  faces?: Member[];
}) {
  return (
    <GlassSurface
      fallback="material-fog [--fog-base:var(--surface-sunken)]"
      tint="surface-sunken"
      className="flex flex-col justify-between gap-4 rounded-2xl border border-line/[0.06] p-4 ring-1 ring-line/5 sm:p-5"
    >
      <dt className="flex items-center gap-2 text-[12px] text-ink-dim">
        <Icon className={cn("h-3.5 w-3.5", tone)} aria-hidden />
        {label}
      </dt>
      <dd className="flex items-end justify-between gap-3">
        <span className="min-w-0">
          <span className="block text-[32px] font-light leading-none tracking-tighter text-ink-strong tabular-nums">
            {value}
          </span>
          <span className="mt-2 block truncate text-[12px] text-ink-dim">{detail}</span>
        </span>
        {faces && faces.length > 0 && (
          <span className="hidden shrink-0 -space-x-1 sm:flex" aria-hidden>
            {faces.map((m) => (
              <UserAvatar
                key={m.id}
                size="sm"
                name={memberDisplayName(m)}
                photoURL={m.photoURL}
                className="ring-2 ring-surface-sunken"
              />
            ))}
          </span>
        )}
      </dd>
    </GlassSurface>
  );
}

function EmptyTeam({
  isInternalManagement,
  className,
}: {
  isInternalManagement: boolean;
  className?: string;
}) {
  return (
    <GlassSurface
      fallback="material-fog [--fog-base:var(--surface-sunken)]"
      tint="surface-sunken"
      className={cn("rounded-3xl border border-line/[0.06] p-8 shadow-raised ring-1 ring-line/5", className)}
      contentClassName="space-y-2"
    >
      <p className="text-[15px] font-medium text-ink">Your team will be in here</p>
      <p className="max-w-prose text-[13px] font-light leading-relaxed text-ink-muted">
        {isInternalManagement ? (
          <>
            Invite people from{" "}
            <Link
              href="/admin"
              className="rounded-sm text-ink underline underline-offset-4 hover:text-ink-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              Admin Tools
            </Link>
            . They show up here, with their workload, as soon as they join.
          </>
        ) : (
          "People show up here, with their workload, once Internal Management invites them."
        )}
      </p>
    </GlassSurface>
  );
}

/* ------------------------------------------------------------------ */
/*  Org chart                                                          */
/* ------------------------------------------------------------------ */

const RANK_LEGEND: { rank: Rank; dot: string }[] = [
  { rank: "OWNER", dot: "bg-orbit-gold" },
  { rank: "EXECUTIVE", dot: "bg-orbit-violet" },
  { rank: "MANAGER", dot: "bg-orbit-blue" },
  { rank: "TEAM_LEAD", dot: "bg-orbit-teal" },
];

function OrgChartSection({
  structure,
  chart,
  memberById,
  user,
  presenceByUid,
  rankOfMember,
  isInternalManagement,
  canManagePeople,
  setProfileUid,
  setManageUid,
}: TeamsViewProps) {
  if (!structure) {
    return (
      <p className="mb-32 text-[13px] font-light text-ink-muted">
        Could not load the org chart. The People view is unaffected. Try again in a moment.
      </p>
    );
  }

  return (
    <ScrollReveal delay={120}>
      <section className="mb-32" aria-labelledby="org-chart-heading">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <h2 id="org-chart-heading" className="sr-only">
            Org chart
          </h2>
          {/* What the halo colours mean, since the cards don't say it in words. */}
          <ul className="flex flex-wrap items-center gap-x-4 gap-y-2" aria-label="Rank colours">
            {RANK_LEGEND.map(({ rank, dot }) => (
              <li key={rank} className="flex items-center gap-1.5 text-[12px] text-ink-dim">
                <span className={cn("h-2 w-2 rounded-full", dot)} aria-hidden />
                {RANK_LABEL[rank]}
              </li>
            ))}
          </ul>
          <p className="text-[12px] text-ink-dim">
            {structure.ownerSeats.current} of{" "}
            {structure.ownerSeats.limit === -1 ? "unlimited" : structure.ownerSeats.limit} owner seats
            {isInternalManagement && (
              <>
                {" · "}
                <Link href="/admin" className="text-ink-muted underline-offset-4 hover:text-ink hover:underline">
                  Edit in Admin Tools
                </Link>
              </>
            )}
          </p>
        </div>

        <div className="rounded-3xl border border-line/[0.05] bg-surface-sunken/25 p-2 ring-1 ring-inset ring-line/[0.03] sm:p-4">
          {chart ? (
            <OrgChartMirror
              chart={chart}
              memberById={memberById}
              viewerId={user.id}
              presenceOf={(uid) => presenceByUid.get(uid)}
              rankOf={rankOfMember}
              canManage={(member) =>
                member.id !== user.id &&
                (member.role === "OWNER" ? isInternalManagement : canManagePeople)
              }
              onOpenProfile={setProfileUid}
              onManage={setManageUid}
            />
          ) : (
            <p className="p-6 text-[13px] font-light text-ink-muted">
              Could not load the chart. The People view is unaffected. Try again in a moment.
            </p>
          )}
        </div>
      </section>
    </ScrollReveal>
  );
}

/* ------------------------------------------------------------------ */
/*  People, grouped by team                                            */
/* ------------------------------------------------------------------ */

interface Group {
  key: string;
  title: string;
  description: string | null;
  /** The department this group is, or null for Leadership and the unplaced. */
  department: ChartDepartment | null;
  /** Whoever is wired directly above the department on the chart. */
  head: Member | null;
  kind: "leadership" | "department" | "unplaced";
  entries: RosterEntry[];
}

function RosterSection(props: TeamsViewProps) {
  const { roster, chart, memberById, presenceByUid, rankOfMember, revokeMode } = props;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("everyone");

  const needle = query.trim().toLowerCase();
  const visible = roster.filter((entry) => {
    const m = entry.workload.member;
    if (filter === "online" && (presenceByUid.get(m.id) ?? "offline") === "offline") return false;
    if (filter === "attention" && !strained(entry) && entry.workload.metrics.overdueTasks === 0) {
      return false;
    }
    if (!needle) return true;
    return [memberDisplayName(m), m.roleDescriptor ?? "", m.email ?? ""].some((s) =>
      s.toLowerCase().includes(needle)
    );
  });

  /* Leadership (above every team), each department in the chart's own
     order, then anyone not yet filed in one. The roster arrives already
     ordered by rank and pressure, so each group keeps that order. */
  const groups = useMemo<Group[]>(() => {
    const departments = chart?.departments ?? [];
    const known = new Set(departments.map((d) => d.id));
    const byDepartment = new Map<string, RosterEntry[]>();
    const leadership: RosterEntry[] = [];
    const unplaced: RosterEntry[] = [];

    for (const entry of visible) {
      const m = entry.workload.member;
      const dept = m.departmentId && known.has(m.departmentId) ? m.departmentId : null;
      if (dept) {
        byDepartment.set(dept, [...(byDepartment.get(dept) ?? []), entry]);
      } else if (rankLevel(rankOfMember(m)) > rankLevel("TEAM_LEAD")) {
        leadership.push(entry);
      } else {
        unplaced.push(entry);
      }
    }

    const headOf = (departmentId: string): Member | null => {
      const above = chart?.parents[`d:${departmentId}`];
      return above?.startsWith("p:") ? (memberById.get(above.slice(2)) ?? null) : null;
    };

    return [
      {
        key: "leadership",
        title: "Leadership",
        description: "Owners and the people above every team",
        department: null,
        head: null,
        kind: "leadership" as const,
        entries: leadership,
      },
      ...departments.map((d) => ({
        key: d.id,
        title: d.name,
        description: d.description,
        department: d,
        head: headOf(d.id),
        kind: "department" as const,
        entries: byDepartment.get(d.id) ?? [],
      })),
      {
        key: "unplaced",
        title: "Not in a team yet",
        description: "Filed into a department from Admin Tools",
        department: null,
        head: null,
        kind: "unplaced" as const,
        entries: unplaced,
      },
    ].filter((g) => g.entries.length > 0);
    // `visible` is rebuilt every render; its inputs are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roster, chart, memberById, rankOfMember, needle, filter, presenceByUid]);

  return (
    <section className="mb-32" aria-label="People">
      {/* ── Find someone ─────────────────────────────────────── */}
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex h-10 w-full items-center gap-2.5 rounded-xl bg-surface-card px-3 ring-1 ring-inset ring-line/[0.06] transition-shadow focus-within:ring-line/[0.16] sm:max-w-xs">
          <Search className="h-3.5 w-3.5 shrink-0 text-ink-faint" aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find someone"
            aria-label="Find someone by name or role"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink placeholder:text-ink-dim focus-visible:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="shrink-0 text-ink-faint transition-colors hover:text-ink"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          )}
        </div>

        <div role="radiogroup" aria-label="Show" className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={cn(
                "h-8 rounded-full px-3.5 text-[12px] ring-1 ring-inset transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus",
                filter === f.id
                  ? "bg-surface-hover text-ink ring-line/[0.12]"
                  : "text-ink-dim ring-line/[0.06] hover:bg-surface-card hover:text-ink-muted"
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {revokeMode && (
        <p className="mb-6 rounded-xl bg-orbit-red/[0.07] px-4 py-3 text-[13px] text-ink-muted ring-1 ring-inset ring-orbit-red/20">
          Choose who to remove with the <X className="inline h-3 w-3 align-[-1px] text-orbit-red" aria-label="remove" /> on
          their card. Their tasks stay, unassigned.
        </p>
      )}

      {groups.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line/[0.1] px-6 py-12 text-center text-[13px] text-ink-dim">
          Nobody matches that. Try another name or show everyone.
        </p>
      ) : (
        <div className="flex flex-col gap-12">
          {groups.map((group) => (
            <TeamGroup key={group.key} group={group} {...props} />
          ))}
        </div>
      )}
    </section>
  );
}

function TeamGroup({ group, presenceByUid, ...props }: TeamsViewProps & { group: Group }) {
  const online = group.entries.filter(
    (e) => (presenceByUid.get(e.workload.member.id) ?? "offline") !== "offline"
  ).length;
  const tint = group.department?.tint ?? null;

  return (
    <section
      aria-labelledby={`team-${group.key}`}
      style={tint ? tintStyle(tint) : undefined}
    >
      {/* The team's header wears its colour; the cards under it don't
          need to. */}
      <div
        className={cn(
          "mb-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl px-4 py-3.5 ring-1 ring-inset",
          group.kind === "department"
            ? "bg-[linear-gradient(90deg,rgb(var(--tint)/0.14)_0%,rgb(var(--tint)/0.03)_70%)] ring-[rgb(var(--tint)/0.18)]"
            : group.kind === "leadership"
              ? "bg-[linear-gradient(90deg,rgb(var(--orbit-gold)/0.10)_0%,transparent_70%)] ring-orbit-gold/15"
              : "border border-dashed border-line/[0.12] ring-transparent"
        )}
      >
        {group.department ? (
          <DepartmentIcon icon={group.department.icon} />
        ) : (
          <span
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] ring-1 ring-inset",
              group.kind === "leadership"
                ? "bg-orbit-gold/15 text-orbit-gold ring-orbit-gold/30"
                : "bg-surface-control text-ink-dim ring-line/[0.08]"
            )}
          >
            {group.kind === "leadership" ? (
              <Crown className="h-4 w-4" strokeWidth={1.75} aria-hidden />
            ) : (
              <UsersRound className="h-4 w-4" strokeWidth={1.75} aria-hidden />
            )}
          </span>
        )}

        <div className="min-w-0 flex-1">
          <h2
            id={`team-${group.key}`}
            className="text-[17px] font-medium tracking-tight text-ink-strong"
          >
            {group.title}
          </h2>
          {group.description && (
            <p className="mt-0.5 truncate text-[12px] text-ink-dim">{group.description}</p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-4 text-[12px] text-ink-dim">
          {group.head && (
            <button
              type="button"
              onClick={() => props.setProfileUid(group.head!.id)}
              className="hidden items-center gap-2 rounded-lg py-1 pr-1 text-left transition-colors hover:text-ink sm:flex"
            >
              <UserAvatar size="sm" name={memberDisplayName(group.head)} photoURL={group.head.photoURL} />
              <span className="leading-tight">
                <span className="block text-[11px] text-ink-dim">Head</span>
                <span className="block text-[12px] text-ink-muted">{memberDisplayName(group.head)}</span>
              </span>
            </button>
          )}
          <span className="tabular-nums">
            {group.entries.length} {group.entries.length === 1 ? "person" : "people"}
            <span className="mx-1.5 text-ink-faint">·</span>
            <span className={online > 0 ? "text-orbit-green" : undefined}>{online} online</span>
          </span>
        </div>
      </div>

      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {group.entries.map((entry, i) => (
          <li key={entry.workload.member.id}>
            <ScrollReveal delay={Math.min(i, 5) * 50} className="h-full">
              <PersonCard entry={entry} presenceByUid={presenceByUid} {...props} />
            </ScrollReveal>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PersonCard({
  entry,
  user,
  presenceByUid,
  rankOfMember,
  revokeMode,
  isInternalManagement,
  internalManagementIds,
  tintByPerson,
  setProfileUid,
  setMemberToRemove,
}: TeamsViewProps & { entry: RosterEntry }) {
  const { workload, focus } = entry;
  const member = workload.member;
  const config = statusConfig[workload.status];
  const presence = presenceByUid.get(member.id) ?? "offline";
  const rank = rankOfMember(member);
  const isSelf = member.id === user.id;
  const removable = revokeMode && !isSelf && (member.role !== "OWNER" || isInternalManagement);
  const { activeTasks, overdueTasks, blockedTasks, completedThisWeek } = workload.metrics;
  const note = statusMessageOf(member);
  const tint = tintByPerson.get(member.id) ?? null;

  const subtitle =
    member.roleDescriptor ||
    (internalManagementIds.has(member.id) ? "Internal Management" : RANK_LABEL[rank]);

  return (
    <InteractiveCard
      surface="fog"
      className={cn(
        "group flex h-full flex-col p-5",
        removable && "ring-1 ring-inset ring-orbit-red/30",
        isSelf && !removable && "ring-1 ring-inset ring-line/[0.14]"
      )}
    >
      {/* Identity */}
      <div className="flex items-start gap-3.5">
        <button
          type="button"
          onClick={() => setProfileUid(member.id)}
          aria-label={`View ${memberDisplayName(member)}'s profile`}
          className="relative z-10 shrink-0 rounded-xl transition-transform duration-300 hover:-translate-y-[2px] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-base"
        >
          <UserAvatar
            photoURL={member.photoURL}
            name={member.name}
            size="lg"
            rank={rank}
            uid={member.id}
            className={rank === "MEMBER" ? "ring-1 ring-line/[0.08]" : undefined}
          />
          <span
            className={cn(
              "absolute -bottom-0.5 -right-0.5 z-10 h-3 w-3 rounded-full border-[2.5px] border-base",
              presenceTone(presence)
            )}
            title={presenceLabel(presence)}
            role="img"
            aria-label={presenceLabel(presence)}
          />
        </button>

        <div className="min-w-0 flex-1 pt-0.5">
          <button
            type="button"
            onClick={() => setProfileUid(member.id)}
            className="relative z-10 block max-w-full truncate text-left text-[15px] font-medium tracking-tight text-ink transition-colors hover:text-ink-strong focus-visible:outline-none focus-visible:underline"
          >
            {memberDisplayName(member)}
          </button>
          <p className="mt-0.5 truncate text-[12px] text-ink-dim">
            {subtitle}
            {isSelf && " · You"}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-[11px] text-ink-dim">
            <span className={cn("h-1.5 w-1.5 rounded-full", presenceTone(presence))} aria-hidden />
            {presenceLabel(presence)}
          </p>
        </div>

        {removable ? (
          <button
            type="button"
            onClick={() => setMemberToRemove(member.id)}
            aria-label={`Remove ${member.name}`}
            className="relative z-20 shrink-0 rounded-full bg-orbit-red/12 p-1.5 text-orbit-red transition-colors hover:bg-orbit-red/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orbit-red/50"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] ring-1 ring-inset ring-line/[0.06]",
              config.text
            )}
            title={`Workload: ${config.label}`}
          >
            <span aria-hidden className={cn("h-1.5 w-1.5 rounded-full", config.dot)} />
            {config.label}
          </span>
        )}
      </div>

      {/* What they told the team about where they are. */}
      {note && (
        <p className="mt-3.5 line-clamp-2 rounded-lg bg-surface-control/50 px-2.5 py-1.5 text-[12px] leading-snug text-ink-muted ring-1 ring-inset ring-line/[0.05]">
          {note.outOfOffice && <span className="font-medium text-orbit-violet">Out of office · </span>}
          {note.text}
        </p>
      )}

      {/* Their main project, in their team's colour. */}
      <div className="mt-auto pt-5" style={tint ? tintStyle(tint) : undefined}>
        <div className="mb-1.5 flex items-baseline justify-between gap-3">
          <span className={cn("truncate text-[12px]", focus ? "text-ink-muted" : "text-ink-dim")}>
            {focus ? focus.projectName : "No work assigned yet"}
          </span>
          {focus && (
            <span className="shrink-0 text-[11px] tabular-nums text-ink-dim">
              {focus.done} of {focus.total}
            </span>
          )}
        </div>
        <div className="h-1 w-full overflow-hidden rounded-full bg-surface-control">
          <div
            className={cn(
              "h-full rounded-full transition-all duration-1000",
              tint ? "bg-[rgb(var(--tint))]" : "bg-ink-strong"
            )}
            style={{ width: `${focus?.percent ?? 0}%` }}
          />
        </div>

        <dl className="mt-4 grid grid-cols-4 gap-1 text-center">
          {[
            { label: "Open", value: activeTasks, tone: "text-ink" },
            { label: "Overdue", value: overdueTasks, tone: overdueTasks > 0 ? "text-orbit-red" : "text-ink-faint" },
            { label: "Blocked", value: blockedTasks, tone: blockedTasks > 0 ? "text-orbit-amber" : "text-ink-faint" },
            { label: "Done", value: completedThisWeek, tone: completedThisWeek > 0 ? "text-orbit-green" : "text-ink-faint" },
          ].map((metric) => (
            <div key={metric.label} className="rounded-lg py-1.5">
              <dd className={cn("text-[16px] font-light leading-none tabular-nums", metric.tone)}>
                {metric.value}
              </dd>
              <dt className="mt-1 text-[11px] leading-none text-ink-dim">{metric.label}</dt>
            </div>
          ))}
        </dl>
      </div>
    </InteractiveCard>
  );
}
