"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/auth-context";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { OrbitLoader } from "@/components/brand/orbit-loader";
import { AppHeader } from "@/components/nav/app-header";
import { MemberProfile } from "@/components/members/member-profile";
import { DestructiveActionModal } from "@/components/ui/destructive-action-modal";
import { TeamsView, type OperatorFocus, type TeamView } from "@/components/teams/teams-view";
import { tintsByPerson } from "@/lib/members/chart-layout";
import type { DepartmentTint } from "@/lib/members/department-tint";
import { getOrgChartAction, type OrgChart } from "@/app/actions/org-chart";
import { WORKLOAD_STATUS } from "@/components/teams/workload-status";
import { ManageMemberDialog } from "@/components/members/manage-member-dialog";
import { removeMemberAction } from "@/app/actions/members/removeMemberAction";
import {
  getTeamStructureAction,
  type TeamStructure,
} from "@/app/actions/team-structure";
import { rankLevel, rankOf } from "@/lib/members/rank";
import type { Member } from "@/types/member";
import { getOrCreateDmAction } from "@/app/actions/messages";
import { getMembersByOrg, subscribeToMembersByOrg } from "@/lib/queries/members";
import { presenceOfMember, type Presence } from "@/lib/members/presence";
import { useNow } from "@/hooks/use-now";
import { canOpenPage } from "@/lib/access/pages";
import { getTasksByOrg } from "@/lib/queries/tasks";
import { getProjectsByOrg } from "@/lib/queries/projects";
import { calculateMemberWorkload } from "@/lib/utils/dashboard-logic";
import { MemberWorkload } from "@/types/dashboard";
import { Task } from "@/types/task";
import { Project } from "@/types/project";

/* ------------------------------------------------------------------ */
/*  Teams — the roster, on real people                                 */
/*                                                                     */
/*  This page used to render three hardcoded strangers and three       */
/*  invented agencies, so a workspace looked staffed by people who did */
/*  not exist while the actual operators were only ever visible in the */
/*  dashboard's Operational Load Grid. The grid has moved here: this   */
/*  is now the one place the org's members and their load are shown.   */
/* ------------------------------------------------------------------ */

const statusConfig = WORKLOAD_STATUS;


/**
 * The project an operator is most invested in right now.
 *
 * Picked by open task count rather than total, so a project they finished
 * last month does not stay pinned to their card. `percent` is their own
 * completion inside that project, not the project's overall health.
 */
function focusFor(
  memberId: string,
  tasks: Task[],
  projectNames: Map<string, string>
): OperatorFocus | null {
  const mine = tasks.filter((t) => t.assignedTo.includes(memberId));
  if (mine.length === 0) return null;

  const byProject = new Map<string, { total: number; done: number; active: number }>();
  for (const task of mine) {
    const entry = byProject.get(task.projectId) ?? { total: 0, done: 0, active: 0 };
    entry.total += 1;
    if (task.status === "done") entry.done += 1;
    else entry.active += 1;
    byProject.set(task.projectId, entry);
  }

  let bestId: string | null = null;
  let best = { total: 0, done: 0, active: 0 };
  for (const [projectId, entry] of byProject) {
    const beatsBest =
      entry.active > best.active ||
      (entry.active === best.active && entry.total > best.total);
    if (beatsBest) {
      bestId = projectId;
      best = entry;
    }
  }
  if (!bestId) return null;

  return {
    projectName: projectNames.get(bestId) ?? "Unknown Project",
    percent: best.total > 0 ? Math.round((best.done / best.total) * 100) : 0,
    done: best.done,
    total: best.total,
  };
}

export default function TeamsPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [workloads, setWorkloads] = useState<MemberWorkload[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const [revokeMode, setRevokeMode] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState<string | null>(null);

  // The same read-only card Messages and the project Personnel Hub open —
  // a face is a face everywhere in the app.
  const [profileUid, setProfileUid] = useState<string | null>(null);
  const [messageError, setMessageError] = useState<string | null>(null);

  // Who owns the workspace and how it is arranged. Null while loading, or
  // when the read failed, in which case the roster still shows and only
  // the tree is missing.
  const [structure, setStructure] = useState<TeamStructure | null>(null);
  const [manageUid, setManageUid] = useState<string | null>(null);
  // The org chart Internal Management wires up in Admin Tools.
  const [chart, setChart] = useState<OrgChart | null>(null);

  // Two ways to look at the same roster. Not persisted: People is the default,
  // since it is the one that answers "who is around and how loaded are they".
  const [view, setView] = useState<TeamView>("roster");

  // Removing members is for owners; inviting happens only in Admin Tools.
  // removeMemberAction re-checks on the server, so this is presentation,
  // not the security boundary.
  const isOwner = user?.role === "OWNER";
  // The viewer is in Internal Management. Only then is the page told who
  // else is (`structure.internalManagementIds`).
  const isInternalManagement = structure?.viewerIsInternalManagement ?? false;
  // Managers name leads and Executives give ranks, so they open the Manage
  // dialog too. It shows each viewer only what they can change, and every
  // action re-checks on the server.
  const canManagePeople =
    isOwner || (structure?.viewerCanAppointLeads ?? false) || (structure?.assignableRanks.length ?? 0) > 0;

  const leadIds = useMemo(
    () => new Set(structure?.departments.flatMap((d) => (d.leadId ? [d.leadId] : [])) ?? []),
    [structure]
  );
  const rankOfMember = useCallback((member: Member) => rankOf(member.role, leadIds.has(member.id)), [leadIds]);

  // Without Projects the roster still shows, with no workload on it.
  const seesProjects = canOpenPage(user, "projects");

  const load = useCallback(async () => {
    if (!user?.orgId) return;

    try {
      const [orgTasks, orgProjects, members, structureResult, chartResult] = await Promise.all([
        seesProjects ? getTasksByOrg(user.orgId) : [],
        seesProjects ? getProjectsByOrg(user.orgId) : [],
        getMembersByOrg(user.orgId),
        getTeamStructureAction(),
        getOrgChartAction(),
      ]);

      setTasks(orgTasks);
      setProjects(orgProjects);
      setWorkloads(members.map((m) => calculateMemberWorkload(m, orgTasks)));
      // Keep what is already drawn when only a re-read failed.
      if (structureResult.success) setStructure(structureResult.structure);
      if (chartResult.success) setChart(chartResult.chart);
      setLoadError(false);
    } catch (err) {
      console.error("[Teams] Failed to resolve the roster:", err);
      setLoadError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.orgId, seesProjects]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push("/login");
      return;
    }
    // No workspace, so no roster to wait for. The pause, as on the
    // dashboard, is for an invite that was only just accepted.
    if (!user.orgId) {
      const timer = setTimeout(() => router.push("/onboarding"), 1500);
      return () => clearTimeout(timer);
    }
    load();
  }, [authLoading, user, router, load]);

  /* The structure is changed in Admin Tools, usually in another tab.
     Coming back to this one picks up whatever Internal Management did
     there, rather than showing the tree as it was when Teams first opened.
     Switching tabs fires both events, so the second one is ignored. */
  useEffect(() => {
    if (!user?.orgId) return;
    let lastLoad = 0;
    const onVisible = () => {
      if (document.visibilityState !== "visible" || Date.now() - lastLoad < 1000) return;
      lastLoad = Date.now();
      void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [user?.orgId, load]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    load();
  }, [load]);

  const projectNames = useMemo(
    () => new Map(projects.map((p) => [p.id, p.name])),
    [projects]
  );

  const onlyViewer = workloads.length === 1 && workloads[0].member.id === user?.id;

  // Empty unless the viewer is in Internal Management themselves.
  const internalManagementIds = useMemo(
    () => new Set(structure?.internalManagementIds ?? []),
    [structure]
  );

  /* Each person's department shade, the same one the chart gives them:
     their card's tint where they're on it, otherwise the department
     they're filed in. */
  const tintByPerson = useMemo(
    () => (chart ? tintsByPerson(chart) : new Map<string, DepartmentTint>()),
    [chart]
  );

  /* Presence is live: the roster is read once, so its copy of
     `lastActivity` and status message would freeze at page load. This
     listener follows the heartbeat as it lands, and the clock lets a
     pulse go stale on its own when someone closes the laptop. */
  const [liveMembers, setLiveMembers] = useState<Member[] | null>(null);
  useEffect(() => {
    if (!user?.orgId) return;
    return subscribeToMembersByOrg(user.orgId, setLiveMembers);
  }, [user?.orgId]);
  const liveById = useMemo(() => new Map(liveMembers?.map((m) => [m.id, m]) ?? []), [liveMembers]);

  const roster = useMemo(
    () =>
      workloads
        .map((workload) => {
          const live = liveById.get(workload.member.id);
          return {
            workload: live
              ? { ...workload, member: { ...workload.member, statusMessage: live.statusMessage } }
              : workload,
            focus: focusFor(workload.member.id, tasks, projectNames),
          };
        })
        .sort((a, b) => {
          // Internal Management first, for those allowed to know who that is.
          const aIm = internalManagementIds.has(a.workload.member.id);
          const bIm = internalManagementIds.has(b.workload.member.id);
          if (aIm !== bIm) return aIm ? -1 : 1;

          // Then highest rank, then whoever is carrying the most pressure.
          const byRank =
            rankLevel(rankOfMember(b.workload.member)) - rankLevel(rankOfMember(a.workload.member));
          if (byRank !== 0) return byRank;

          const byPressure =
            statusConfig[a.workload.status].weight - statusConfig[b.workload.status].weight;
          if (byPressure !== 0) return byPressure;

          return (a.workload.member.name || "").localeCompare(b.workload.member.name || "");
        }),
    [workloads, liveById, tasks, projectNames, rankOfMember, internalManagementIds]
  );

  const totals = useMemo(() => {
    const sum = (pick: (w: MemberWorkload) => number) =>
      workloads.reduce((n, w) => n + pick(w), 0);

    const strained = workloads.filter(
      (w) => w.status === "heavy" || w.status === "needs-attention"
    ).length;

    return {
      active: sum((w) => w.metrics.activeTasks),
      overdue: sum((w) => w.metrics.overdueTasks),
      wins: sum((w) => w.metrics.completedThisWeek),
      saturation: workloads.length > 0 ? Math.round((strained / workloads.length) * 100) : 0,
      unassigned: tasks.filter((t) => t.status !== "done" && t.assignedTo.length === 0).length,
    };
  }, [workloads, tasks]);

  const now = useNow();

  const presenceByUid = useMemo(() => {
    const source = liveMembers && liveMembers.length > 0 ? liveMembers : workloads.map((w) => w.member);
    return new Map<string, Presence>(source.map((m) => [m.id, presenceOfMember(m, now)]));
  }, [liveMembers, workloads, now]);

  /* The roster by id: the chart carries names and ranks, the roster
     carries descriptors and presence for the cards. */
  const memberById = useMemo(
    () => new Map(workloads.map((w) => [w.member.id, w.member])),
    [workloads]
  );

  const removableCount = useMemo(
    () =>
      workloads.filter(
        // Owners are removable only by Internal Management.
        (w) => (w.member.role !== "OWNER" || isInternalManagement) && w.member.id !== user?.id
      ).length,
    [workloads, user?.id, isInternalManagement]
  );

  /**
   * Message from the profile card.
   *
   * The dm may not exist yet, and /messages only deep-links by
   * conversation id, so the thread is resolved here first and the page is
   * handed a real id. The card has already closed itself by the time this
   * runs, which is why a failure needs somewhere on the page to land.
   */
  const openDm = useCallback(
    async (targetUid: string) => {
      setMessageError(null);
      try {
        const result = await getOrCreateDmAction({ targetUid });
        if (result.success) {
          router.push(`/messages?c=${result.conversationId}`);
        } else {
          setMessageError(result.error);
        }
      } catch (err) {
        console.error("[Teams] Could not open the conversation:", err);
        setMessageError("Could not open that conversation. Try again from Messages.");
      }
    },
    [router]
  );

  const handleRemove = async (): Promise<{ success: boolean; error?: string }> => {
    if (!memberToRemove || !user?.id) {
      return { success: false, error: "Missing target or session. Re-authenticate and retry." };
    }

    // Client-side OWNER gate — the server action also enforces this.
    if (!isOwner) {
      return { success: false, error: "Only the workspace owner can remove members." };
    }

    try {
      const result = await removeMemberAction({ targetUserId: memberToRemove, uid: user.id });

      if (result.success) {
        setMemberToRemove(null);
        if (removableCount <= 1) setRevokeMode(false);
        await load();
      }

      // Always return the result so the modal can surface errors inline.
      return result;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "An unexpected error occurred during revocation.";
      console.error("[Revoke Node Access]:", message);
      return { success: false, error: message };
    }
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-[100dvh] w-full bg-ground flex flex-col items-center justify-center gap-6">
        <OrbitLoader />
      </div>
    );
  }

  if (!user) return null;

  return (
    <DashboardShell className="bg-ground text-ink min-h-screen selection:bg-surface-hover selection:text-ink-strong">
      {/* Top nav */}
      <AppHeader user={user} />

      <TeamsView
        user={user}
        view={view}
        setView={(next) => {
          setView(next);
          // The button that ends remove mode only shows on People.
          setRevokeMode(false);
        }}
        roster={roster}
        totals={totals}
        isOwner={isOwner}
        isInternalManagement={isInternalManagement}
        canManagePeople={canManagePeople}
        removableCount={removableCount}
        revokeMode={revokeMode}
        setRevokeMode={setRevokeMode}
        messageError={messageError}
        setMessageError={setMessageError}
        // A failed re-read leaves the roster already on screen in place.
        loadError={loadError && workloads.length === 0}
        refresh={refresh}
        refreshing={refreshing}
        onlyViewer={onlyViewer}
        structure={structure}
        chart={chart}
        memberById={memberById}
        presenceByUid={presenceByUid}
        rankOfMember={rankOfMember}
        tintByPerson={tintByPerson}
        internalManagementIds={internalManagementIds}
        setProfileUid={setProfileUid}
        setManageUid={setManageUid}
        setMemberToRemove={setMemberToRemove}
      />

      {/* Tapping any face on the roster opens the same read-only card the
          Messages rail and the project Personnel Hub open. Tasks are
          already in hand here, so the card costs no extra read for them;
          engagements it fetches itself, on open rather than on load. */}
      {user.orgId && (
        <MemberProfile
          member={profileUid ? (workloads.find((w) => w.member.id === profileUid)?.member ?? null) : null}
          onClose={() => setProfileUid(null)}
          viewer={{ id: user.id, orgId: user.orgId }}
          tasks={tasks}
          chart={chart}
          projectNames={projectNames}
          onMessage={openDm}
        />
      )}

      {/* Modals */}
      {structure && canManagePeople && (
        <ManageMemberDialog
          member={manageUid ? (workloads.find((w) => w.member.id === manageUid)?.member ?? null) : null}
          structure={structure}
          viewerRole={user.role}
          viewerIsInternalManagement={isInternalManagement}
          onClose={() => setManageUid(null)}
          onChanged={load}
          onRemove={setMemberToRemove}
        />
      )}
      {isOwner && (
        <>
          <DestructiveActionModal
            isOpen={!!memberToRemove}
            onClose={() => setMemberToRemove(null)}
            onConfirm={handleRemove}
            title="Remove from workspace?"
            entityName={workloads.find((w) => w.member.id === memberToRemove)?.member.name || ""}
            description="They lose access to this workspace straight away."
            warningMessage="Their tasks stay, but they're unassigned from them. You can invite them back later."
            actionLabel="Remove member"
          />
        </>
      )}
    </DashboardShell>
  );
}
