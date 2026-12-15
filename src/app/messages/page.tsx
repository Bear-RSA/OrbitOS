"use client";

import { AppHeader } from "@/components/nav/app-header";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/contexts/auth-context";
import { useCall } from "@/contexts/call-context";
import { subscribeToMembersByOrg } from "@/lib/queries/members";
import {
  clearConversation,
  subscribeToChannels,
  subscribeToConversation,
  subscribeToConversations,
} from "@/lib/queries/messages";
import { townHallConversationId } from "@/lib/messages/conversation-id";
import { getOrCreateDmAction, getOrCreateTownHallAction } from "@/app/actions/messages";
import { ensureTeamChannelsAction } from "@/app/actions/channels";
import { ChannelDialog, type ChannelTeam } from "@/components/messages/channel-dialog";
import { groupChannelsByTeam } from "@/lib/messages/teams";
import { canManageChannel, conversationFacts, isOverseerRole } from "@/lib/messages/access";
import { MessageThread } from "@/components/messages/message-thread";
import { CreateGroupDialog } from "@/components/messages/create-group-dialog";
import { MemberProfile } from "@/components/members/member-profile";
import {
  ConversationList,
  type ConversationTab,
} from "@/components/messages/conversation-list";
import { OrbitLoader } from "@/components/brand/orbit-loader";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { conversationTitle } from "@/lib/messages/summary";
import { TOWN_HALL_NAME, type Conversation } from "@/types/message";
import type { Member } from "@/types/member";
import { cn } from "@/lib/utils/classnames";
import { compareRoles, roleLabel } from "@/lib/members/rank";
import { getOrgChartAction, type OrgChart } from "@/app/actions/org-chart";
import { tintsByPerson } from "@/lib/members/chart-layout";
import type { DepartmentTint } from "@/lib/members/department-tint";

/* ------------------------------------------------------------------ */
/*  Messages                                                           */
/*                                                                     */
/*  Two panes: threads on the left, the open one on the right.         */
/*                                                                     */
/*  This page owns the listeners and the selection; the rail and the   */
/*  thread render what it holds. Keeping selection here is what lets   */
/*  opening a dm from People, and creating a group from the dialog,    */
/*  both end the same way — with that conversation on screen.          */
/* ------------------------------------------------------------------ */

/**
 * `useSearchParams` opts the tree into client-side rendering, which Next
 * requires a Suspense boundary around. The fallback is the same loader
 * the screen shows while the profile resolves, so the boundary is
 * invisible.
 */
export default function MessagesPage() {
  return (
    <Suspense fallback={<OpeningChannels />}>
      <MessagesScreen />
    </Suspense>
  );
}

function OpeningChannels() {
  return (
    <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center gap-6 bg-ground">
      <OrbitLoader />
      <span className="text-[12px] text-ink-dim">
        Opening Channels
      </span>
    </div>
  );
}

function MessagesScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();

  const [members, setMembers] = useState<Member[]>([]);
  const [townHall, setTownHall] = useState<Conversation | null>(null);
  const [threads, setThreads] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /* Phones show one pane at a time: the list (Town Hall, chats, people) or
     the open thread. Desktop shows both and ignores this. A link that
     names a thread (`?c=`) lands in it; otherwise you start at the list. */
  const [mobilePane, setMobilePane] = useState<"list" | "thread">(() =>
    searchParams.get("c") ? "thread" : "list"
  );
  /** Picking a conversation, on any screen, also shows it on a phone. */
  const openConversation = useCallback((conversationId: string) => {
    setSelectedId(conversationId);
    setMobilePane("thread");
  }, []);
  const [active, setActive] = useState<Conversation | null>(null);
  const [tab, setTab] = useState<ConversationTab>("chats");
  const [opening, setOpening] = useState<string | null>(null);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [profileUid, setProfileUid] = useState<string | null>(null);
  /* The thread awaiting a "yes, clear it". Held by id rather than as a
     boolean so the dialog can name what it is about to clear. */
  const [clearingId, setClearingId] = useState<string | null>(null);
  const [clearBusy, setClearBusy] = useState(false);
  /* Calls are held by the session, not by this page — a room that ended
     because somebody opened Projects is not a room anyone would use. One
     at a time is enforced there too: see `contexts/call-context`. */
  const { callPerson, joinGroupCall } = useCall();
  const [error, setError] = useState<string | null>(null);
  const [channels, setChannels] = useState<Conversation[]>([]);
  const [channelDialog, setChannelDialog] = useState<
    | { kind: "create"; teams: ChannelTeam[]; defaultTeamId: string | null }
    | { kind: "edit"; channel: Conversation; teamName: string }
    | null
  >(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) router.push("/login");
    else if (!user.orgId) router.push("/dashboard");
  }, [authLoading, user, router]);

  const uid = user?.id;
  const orgId = user?.orgId;

  /* The directory sender names and the People tab are drawn from. Same
     listener the dashboard and the Personnel Network already use. */
  useEffect(() => {
    if (!orgId) return;
    return subscribeToMembersByOrg(orgId, setMembers);
  }, [orgId]);

  /* Each person's department shade, read once from the org chart so a
     face in the rail wears the same colour it does on Teams. A chart that
     fails to load just leaves the rows plain. */
  const [chart, setChart] = useState<OrgChart | null>(null);
  useEffect(() => {
    if (!orgId) return;
    let cancelled = false;
    getOrgChartAction().then((result) => {
      if (!cancelled && result.success) setChart(result.chart);
    });
    return () => {
      cancelled = true;
    };
  }, [orgId]);
  const shades = useMemo(
    () => (chart ? tintsByPerson(chart) : new Map<string, DepartmentTint>()),
    [chart]
  );

  /* Town Hall's id is derivable, so the listener opens immediately and
     does not wait on the round trip that materializes the document —
     it simply reports null until the write lands. */
  const townHallId = useMemo(
    () => (orgId ? townHallConversationId(orgId) : null),
    [orgId]
  );

  useEffect(() => {
    if (!townHallId) return;
    return subscribeToConversation(townHallId, setTownHall);
  }, [townHallId]);

  useEffect(() => {
    if (!orgId) return;

    let cancelled = false;
    getOrCreateTownHallAction().then((result) => {
      if (cancelled || result.success) return;
      setError(result.error);
    });

    return () => {
      cancelled = true;
    };
  }, [orgId]);

  /* Dms and groups. Town Hall is not in this query — it has no
     participant list to match on. */
  useEffect(() => {
    if (!uid || !orgId) return;
    return subscribeToConversations(uid, orgId, setThreads);
  }, [uid, orgId]);

  /* Team channels. Their own listener, because a channel carries no
     participant list — the query names the team instead, in the shape
     the read rule is proven against (see `subscribeToChannels`). */
  const viewerRole = user?.role ?? null;
  const viewerDepartmentId = user?.departmentId ?? null;
  const overseer = isOverseerRole(viewerRole);

  useEffect(() => {
    if (!orgId) return;
    if (overseer) return subscribeToChannels(orgId, { all: true }, setChannels);
    if (viewerDepartmentId) {
      return subscribeToChannels(orgId, { departmentId: viewerDepartmentId }, setChannels);
    }
    setChannels([]);
  }, [orgId, overseer, viewerDepartmentId]);

  /* Each team's General, materialized on first touch like Town Hall.
     Re-run when the viewer moves team, since that is a new team to open. */
  useEffect(() => {
    if (!orgId || (!overseer && !viewerDepartmentId)) return;
    void ensureTeamChannelsAction().then((result) => {
      if (!result.success) console.error("[Messages] Team channels:", result.error);
    });
  }, [orgId, overseer, viewerDepartmentId]);

  const teams = useMemo(
    () =>
      uid && chart
        ? groupChannelsByTeam(channels, chart.departments, {
            uid,
            role: viewerRole,
            departmentId: viewerDepartmentId,
          })
        : [],
    [uid, chart, channels, viewerRole, viewerDepartmentId]
  );

  /* `?c=` lets the notification panel hand you the thread it was telling
     you about, rather than dropping you at Town Hall to go find it. An
     id you have no business reading simply fails the rules and leaves
     the pane empty, so this is a convenience, not a way in. */
  const requestedId = searchParams.get("c");

  /* Otherwise Town Hall: it is the one thread everybody has. */
  useEffect(() => {
    if (selectedId) return;
    if (requestedId) setSelectedId(requestedId);
    else if (townHallId) setSelectedId(townHallId);
  }, [selectedId, requestedId, townHallId]);

  /* The open thread is watched by id rather than picked out of the list
     above. A dm opened a moment ago has not reached that query yet —
     the listener has to catch up with the write — and the thread must
     not sit blank while it does. */
  useEffect(() => {
    if (!selectedId) return;
    return subscribeToConversation(selectedId, setActive);
  }, [selectedId]);

  const openDm = useCallback(async (targetUid: string) => {
    setOpening(targetUid);
    setError(null);
    try {
      const result = await getOrCreateDmAction({ targetUid });
      if (result.success) {
        openConversation(result.conversationId);
        setTab("chats");
      } else {
        setError(result.error);
      }
    } finally {
      setOpening(null);
    }
  }, [openConversation]);

  const liveNames = useMemo(
    () => Object.fromEntries(members.map((m) => [m.id, m.name])),
    [members]
  );

  const confirmClear = useCallback(async () => {
    if (!clearingId || !uid) return;

    setClearBusy(true);
    setError(null);
    try {
      await clearConversation(clearingId, uid);

      /* Land somewhere real. The thread just left the rail, so leaving
         it selected would show a pane for a chat that is no longer in
         the list beside it. */
      if (selectedId === clearingId) setSelectedId(townHallId);
      setClearingId(null);
    } catch (err) {
      console.error("[Messages] Could not clear conversation:", err);
      setError("Could not clear that chat.");
    } finally {
      setClearBusy(false);
    }
  }, [clearingId, uid, selectedId, townHallId]);

  const directory = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  /* Owners first, then alphabetical — the same ordering the Personnel
     Network uses, so the two lists read as one workspace. */
  const people = useMemo(
    () =>
      members
        .filter((m) => m.id !== uid)
        .sort((a, b) => {
          if (a.role !== b.role) return compareRoles(a.role, b.role);
          return a.name.localeCompare(b.name);
        }),
    [members, uid]
  );

  if (authLoading || !user?.orgId) return <OpeningChannels />;

  /* Named in the confirmation, so nobody clears the wrong thread from a
     rail of near-identical rows. */
  const clearing = clearingId ? threads.find((c) => c.id === clearingId) : null;
  const clearedTitle = clearing
    ? conversationTitle(clearing, user.id, liveNames)
    : "This chat";

  /* Who is in the room, by name. A count would tell the reader how many
     people can see what they are about to write but not which ones,
     which is the part that changes what gets said. */
  const participantSummary = (conversation: Conversation): string => {
    const names = (conversation.participantIds ?? []).map(
      (id) => liveNames[id] || conversation.participantNames?.[id] || "Unknown member"
    );
    if (names.length === 0) return "No participants";
    if (names.length <= 3) return names.join(", ");
    return `${names.slice(0, 3).join(", ")} +${names.length - 3}`;
  };

  const subtitleFor = (conversation: Conversation | null): string | undefined => {
    if (!conversation) return undefined;
    if (conversation.type === "townhall") return "Announcements — owners post, everyone reads";
    if (conversation.type === "channel") {
      const team = chart?.departments.find((d) => d.id === conversation.departmentId);
      return [
        team?.name ?? "Team channel",
        conversation.archivedAt ? "Archived" : conversation.description,
      ]
        .filter(Boolean)
        .join(" · ");
    }
    if (conversation.type === "group") return participantSummary(conversation);

    const partnerUid = conversation.participantIds?.find((id) => id !== user.id);
    const partner = partnerUid ? directory.get(partnerUid) : undefined;
    return partner?.roleDescriptor || roleLabel(partner?.role);
  };

  /* Viewport minus the h-10 site credit below it and its home-indicator pad. */
  return (
    <div className="flex h-[calc(100dvh-2.5rem-env(safe-area-inset-bottom,0px))] flex-col bg-ground text-ink">
      <AppHeader user={user} variant="flush" />

      <main data-tour="messages" className="mx-auto flex w-full max-w-6xl flex-1 gap-4 overflow-hidden px-5 py-5 sm:px-8 lg:px-10">
        <ConversationList
          viewerUid={user.id}
          members={members}
          people={people}
          shades={shades}
          townHallId={townHallId}
          townHall={townHall}
          threads={threads}
          selectedId={selectedId}
          tab={tab}
          opening={opening}
          onTabChange={setTab}
          onSelect={openConversation}
          className={mobilePane === "list" ? "flex" : "hidden"}
          onOpenDm={(targetUid) => void openDm(targetUid)}
          onOpenProfile={setProfileUid}
          onCreateGroup={() => setCreateGroupOpen(true)}
          onClearConversation={setClearingId}
          teams={teams}
          teamsReady={chart !== null}
          onCreateChannel={(departmentId) =>
            setChannelDialog({
              kind: "create",
              teams: teams.map((g) => ({ id: g.team.id, name: g.team.name })),
              defaultTeamId: departmentId ?? teams[0]?.team.id ?? null,
            })
          }
        />

        <div
          className={cn(
            "min-w-0 flex-1 flex-col sm:flex",
            mobilePane === "thread" ? "flex" : "hidden"
          )}
        >
          {error && (
            <p className="mb-3 rounded-lg bg-orbit-red/10 px-4 py-3 font-mono text-[11px] text-orbit-red ring-1 ring-orbit-red/20">
              {error}
            </p>
          )}

          <div data-tour="message-thread" className="min-h-0 flex-1">
            <MessageThread
              conversation={active}
              viewer={{
                id: user.id,
                name: user.name,
                orgId: user.orgId,
                role: user.role,
                departmentId: user.departmentId ?? null,
                photoURL: user.photoURL,
              }}
              onEditChannel={
                active?.type === "channel" &&
                canManageChannel({
                  ...conversationFacts(active, {
                    uid: user.id,
                    orgId: user.orgId,
                    role: user.role,
                    departmentId: user.departmentId ?? null,
                  }),
                  createdBy: active.createdBy,
                  departmentLeadId:
                    chart?.departments.find((d) => d.id === active.departmentId)?.leadId ?? null,
                  isDefaultChannel: active.isDefaultChannel === true,
                }).allowed
                  ? () =>
                      setChannelDialog({
                        kind: "edit",
                        channel: active,
                        teamName:
                          chart?.departments.find((d) => d.id === active.departmentId)?.name ??
                          "this team",
                      })
                  : undefined
              }
              members={members}
              shades={shades}
              /* Only for the beat before the document arrives. Naming
                 Town Hall unconditionally here would put its title over
                 a dm that is still loading. */
              fallbackTitle={selectedId === townHallId ? TOWN_HALL_NAME : "Conversation"}
              subtitle={subtitleFor(active)}
              onOpenProfile={setProfileUid}
              onCall={callPerson}
              onBack={() => setMobilePane("list")}
              onGroupCall={(conversationId) =>
                joinGroupCall(
                  conversationId,
                  threads.find((c) => c.id === conversationId)?.name?.trim() ||
                    "Group call"
                )
              }
            />
          </div>
        </div>
      </main>

      {/* One card, four ways in: the dm banner, the faces on a group
          header, any avatar in the transcript, and a row in People. */}
      <MemberProfile
        member={profileUid ? (directory.get(profileUid) ?? null) : null}
        onClose={() => setProfileUid(null)}
        viewer={{ id: user.id, orgId: user.orgId }}
        onMessage={(targetUid) => void openDm(targetUid)}
        /* Already in hand from the rail's listener — no second read, and
           no denied get when the two have never spoken. */
        dm={
          profileUid
            ? (threads.find(
                (c) => c.type === "dm" && c.participantIds?.includes(profileUid)
              ) ?? null)
            : null
        }
        chart={chart}
      />

      {/* Worth a confirmation: it is undoable in the sense that a new
          message brings the thread back, but the history before it is
          gone from this person's view and there is no undo button. */}
      <ConfirmDialog
        open={clearingId !== null}
        onOpenChange={(next) => !next && setClearingId(null)}
        title="Clear this chat?"
        description={
          clearingId
            ? `${clearedTitle} leaves your chats and its history is hidden from you. Nothing is deleted — everyone else keeps their copy, and the chat returns if anyone writes in it again.`
            : ""
        }
        confirmText="Clear chat"
        variant="destructive"
        loading={clearBusy}
        onConfirm={() => void confirmClear()}
      />

      <ChannelDialog
        mode={channelDialog}
        onClose={() => setChannelDialog(null)}
        onCreated={(conversationId) => {
          openConversation(conversationId);
          setTab("teams");
        }}
      />

      <CreateGroupDialog
        open={createGroupOpen}
        onOpenChange={setCreateGroupOpen}
        people={people}
        onCreated={(conversationId) => {
          openConversation(conversationId);
          setTab("chats");
        }}
      />
    </div>
  );
}
