"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { doc, onSnapshot } from "firebase/firestore";
import { Expand, Footprints, Maximize2, MessageSquare, Minimize, Minus, Paintbrush, Phone, Plus, UserRound } from "lucide-react";

import { getOrCreateDmAction } from "@/app/actions/messages";
import { saveOfficeAvatarAction, saveOfficeSettingsAction } from "@/app/actions/office";
import { getTeamStructureAction } from "@/app/actions/team-structure";
import { OrbitLoader } from "@/components/brand/orbit-loader";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { MemberProfile } from "@/components/members/member-profile";
import { AppHeader } from "@/components/nav/app-header";
import { OfficeComputer } from "@/components/office/office-computer";
import { OfficeCustomiser } from "@/components/office/office-customiser";
import { HrPanel } from "@/components/office/office-hr";
import {
  AvatarPanel,
  DOCK,
  MeetingPanel,
  MinutesPanel,
  NotesPanel,
  Panel,
  panelCard,
  PeopleList,
  SeatsPanel,
  SpacesPanel,
  TasksPanel,
  TimerPanel,
  useDeskTimer,
  useOfficeDesk,
  type ToolPanel,
} from "@/components/office/office-tools";
import { OfficeWorld } from "@/components/office/office-world";
import type { Computer, OfficeScene, SceneLook, ScenePerson, SeatState } from "@/components/office/world/scene";
import { UserAvatar } from "@/components/ui/user-avatar";
import { useAuth } from "@/contexts/auth-context";
import { useCall } from "@/contexts/call-context";
import { useNow } from "@/hooks/use-now";
import { canOpenPage } from "@/lib/access/pages";
import { callParticipants } from "@/lib/calls/party";
import { isDeskOrg } from "@/lib/desk/access-client";
import { db } from "@/lib/firebase/client";
import { DEPARTMENT_TINTS, tintOf } from "@/lib/members/department-tint";
import { presenceLabel, presenceOfMember, presenceTone, statusMessageOf, wantsQuiet } from "@/lib/members/presence";
import { memberDisplayName } from "@/lib/members/profile";
import { normaliseRole } from "@/lib/members/rank";
import { lookOf, type AvatarLook } from "@/lib/office/avatar";
import { buildMinutes, MAX_MINUTES, type DeskTask } from "@/lib/office/desk";
import { DEFAULT_OFFICE, officeSettingsOf, THEMES, type OfficeSettings } from "@/lib/office/themes";
import { officeCounts, planWorld, type MeetingRoom, type WorldCall, type WorldDepartment, type WorldPerson } from "@/lib/office/world-plan";
import { subscribeToActiveCalls } from "@/lib/queries/calls";
import { subscribeToMembersByOrg } from "@/lib/queries/members";
import { saveOfficeSpot, subscribeToOfficeSpots } from "@/lib/queries/office-spots";
import { EMOTES, type OfficeSpot } from "@/lib/office/spots";
import { cn } from "@/lib/utils/classnames";
import type { Member } from "@/types/member";
import { resolvePreferences } from "@/types/preferences";

/* ------------------------------------------------------------------ */
/*  /office — the virtual office                                       */
/*                                                                     */
/*  The whole screen is the office, in 3D: meeting rooms, cubicles and */
/*  a coffee lounge, with the team where their presence puts them      */
/*  (`lib/office/world-plan`). Everyone on a call sits round one       */
/*  meeting table, a room per call, as soon as the call starts. You    */
/*  walk round it yourself and sit where you like; the others move     */
/*  only when their status does.                                       */
/*                                                                     */
/*  Over it: the app's header, a dock of tools along the bottom, and   */
/*  the panel on the right for whoever you picked or the tool open.    */
/*                                                                     */
/*  A view of the team, so it opens for whoever may open Teams         */
/*  (`/office` maps to the "teams" page in `lib/access/pages`). It     */
/*  reads what Teams reads, the workspace document for its name and    */
/*  look, and the calls running now. Your avatar, tasks and notes are  */
/*  saved by `app/actions/office`.                                     */
/* ------------------------------------------------------------------ */

type Group = { title: string; ids: string[] };

export default function OfficePage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { callPerson, engaged, outgoing, minimize } = useCall();
  const now = useNow(30_000);

  const [members, setMembers] = useState<Member[] | null>(null);
  const [departments, setDepartments] = useState<WorldDepartment[]>([]);
  const [calls, setCalls] = useState<WorldCall[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [profileUid, setProfileUid] = useState<string | null>(null);
  const [messageError, setMessageError] = useState<string | null>(null);
  const [panel, setPanel] = useState<ToolPanel | null>(null);
  const [noteRoomId, setNoteRoomId] = useState<string | null>(null);
  const [meetingRoomId, setMeetingRoomId] = useState<string | null>(null);
  const [seatState, setSeatState] = useState<SeatState>({ selected: null, pending: null, seated: null });
  const [notice, setNotice] = useState<string | null>(null);
  const [computer, setComputer] = useState<Computer | null>(null);
  const [minutesId, setMinutesId] = useState<string | null>(null);
  /* Your call, while it runs: when it started, and what the notes and tasks were then, for its minutes. */
  const [myCall, setMyCall] = useState<{ startedAt: number; notes: Record<string, string>; tasks: DeskTask[] } | null>(null);
  const attendeesRef = useRef<Set<string>>(new Set());
  const callRoomRef = useRef<{ id: string; name: string } | null>(null);

  const [orgName, setOrgName] = useState("");
  const [office, setOffice] = useState<OfficeSettings>(DEFAULT_OFFICE);
  // While an Owner customises, the office shows their draft instead of what is saved.
  const [draft, setDraft] = useState<OfficeSettings | null>(null);
  const [savingLook, setSavingLook] = useState(false);
  const [lookError, setLookError] = useState<string | null>(null);

  // Your avatar while you edit it.
  const [avatarDraft, setAvatarDraft] = useState<AvatarLook | null>(null);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  const sceneRef = useRef<OfficeScene | null>(null);
  // The computer covers the whole office: stop drawing it meanwhile.
  useEffect(() => {
    sceneRef.current?.setPaused(computer !== null);
  }, [computer]);
  const [spots, setSpots] = useState<Map<string, OfficeSpot>>(() => new Map());
  const [fullScreen, setFullScreen] = useState(false);
  useEffect(() => {
    const sync = () => setFullScreen(Boolean(document.fullscreenElement));
    sync();
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  const toggleFullScreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void document.documentElement.requestFullscreen?.().catch(() => {});
  }, []);
  const allowed = canOpenPage(user, "teams");
  const isOwner = normaliseRole(user?.role) === "OWNER";

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push("/login?redirect=%2Foffice");
      return;
    }
    if (!user.orgId) {
      const timer = setTimeout(() => router.push("/onboarding"), 1500);
      return () => clearTimeout(timer);
    }
  }, [authLoading, user, router]);

  // Presence is live, so the roster is a listener rather than a read.
  useEffect(() => {
    if (!user?.orgId || !allowed) return;
    return subscribeToMembersByOrg(user.orgId, setMembers);
  }, [user?.orgId, allowed]);

  // The calls running now: each gets its own meeting room.
  useEffect(() => {
    if (!user?.orgId || !allowed) return;
    return subscribeToActiveCalls(user.orgId, (list) =>
      setCalls(
        list.map((c) => ({
          id: c.id,
          participants: callParticipants(c),
          startedMs: c.answeredAt?.toMillis?.() ?? c.createdAt?.toMillis?.() ?? 0,
          roomId: c.officeRoom ?? null,
        }))
      )
    );
  }, [user?.orgId, allowed]);

  // The workspace's name and its office's look. Live, so a saved change reaches everyone at once.
  useEffect(() => {
    if (!user?.orgId || !allowed) return;
    return onSnapshot(
      doc(db, "organizations", user.orgId),
      (snap) => {
        const data = snap.data() ?? {};
        setOrgName(typeof data.name === "string" ? data.name : "");
        setOffice(officeSettingsOf(data.office));
      },
      (err) => console.error("[Office] Could not read the workspace:", err)
    );
  }, [user?.orgId, allowed]);

  // Departments colour the cubicles and keep their people together.
  useEffect(() => {
    if (!user?.orgId || !allowed) return;
    let live = true;
    getTeamStructureAction()
      .then((result) => {
        if (!live || !result.success) return;
        setDepartments(result.structure.departments.map((d) => ({ id: d.id, name: d.name, rgb: DEPARTMENT_TINTS[tintOf(d)].rgb })));
      })
      .catch((err) => console.error("[Office] Could not read the departments:", err));
    return () => {
      live = false;
    };
  }, [user?.orgId, allowed]);

  const showNotice = useCallback((message: string) => setNotice(message), []);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3200);
    return () => clearTimeout(t);
  }, [notice]);

  const { desk, setDesk, loaded: deskLoaded, error: deskError } = useOfficeDesk(!!user?.orgId && allowed);
  const preferences = useMemo(() => resolvePreferences(user?.preferences), [user?.preferences]);
  const timer = useDeskTimer({ desk, setDesk, loaded: deskLoaded, uid: user?.id ?? "", preferences, onNotice: showNotice });
  const deskRef = useRef(desk);
  deskRef.current = desk;

  // A call starting puts you in a meeting room; one ending leaves its minutes.
  useEffect(() => {
    if (engaged && !myCall) {
      attendeesRef.current = new Set();
      callRoomRef.current = null;
      setMyCall({ startedAt: Date.now(), notes: { ...deskRef.current.roomNotes }, tasks: deskRef.current.tasks });
    }
    if (!engaged && myCall) {
      const room = callRoomRef.current;
      const after = deskRef.current;
      const minutes = buildMinutes({
        id: `m${Date.now().toString(36)}`,
        room: room ? `${room.name} Meeting Room` : "Call",
        startedAt: myCall.startedAt,
        endedAt: Date.now(),
        attendees: [...attendeesRef.current],
        notesBefore: room ? myCall.notes[room.id] ?? "" : "",
        notesAfter: room ? after.roomNotes[room.id] ?? "" : "",
        tasksBefore: myCall.tasks,
        tasksAfter: after.tasks,
      });
      setDesk((d) => ({ ...d, minutes: [minutes, ...d.minutes].slice(0, MAX_MINUTES) }), true);
      setMyCall(null);
      setMinutesId(minutes.id);
      setPanel("minutes");
      setSelectedId(null);
      sceneRef.current?.resetView();
    }
  }, [engaged, myCall, setDesk]);

  const people: WorldPerson[] = useMemo(
    () =>
      (members ?? []).map((m) => ({
        id: m.id,
        name: memberDisplayName(m),
        departmentId: m.departmentId ?? null,
        presence: presenceOfMember(m, now),
        seniority: { OWNER: 2, EXECUTIVE: 1 }[normaliseRole(m.role) as string] ?? 0,
      })),
    [members, now]
  );
  /* While you are on a call, you're in a meeting room at once — before the call
     service has stamped it — with whoever you rang. */
  const outgoingUid = outgoing?.uid ?? null;
  const outgoingRoom = outgoing?.officeRoom ?? null;
  const planned = useMemo(() => {
    if (!myCall || !user) return { people, calls };
    return {
      people: people.map((p) => (p.id === user.id ? { ...p, presence: "in-call" as const } : p)),
      calls: [
        ...calls,
        { id: "your-call", participants: [user.id, ...(outgoingUid ? [outgoingUid] : [])], startedMs: myCall.startedAt, roomId: outgoingRoom },
      ],
    };
  }, [myCall, user, people, calls, outgoingUid, outgoingRoom]);
  const plan = useMemo(() => planWorld(planned.people, departments, planned.calls), [planned, departments]);
  const counts = useMemo(() => officeCounts(people), [people]);
  const memberById = useMemo(() => new Map((members ?? []).map((m) => [m.id, m])), [members]);
  const scenePeople = useMemo(
    () =>
      new Map<string, ScenePerson>(
        people.map((p) => [p.id, { id: p.id, name: p.name, presence: p.presence, look: lookOf(p.id, memberById.get(p.id)?.officeAvatar) }])
      ),
    [people, memberById]
  );
  const names = useMemo(() => new Map(people.map((p) => [p.id, p.name])), [people]);
  const peopleForList = useMemo(() => new Map(people.map((p) => [p.id, { name: p.name, presence: p.presence }])), [people]);

  // Open the meeting room you're in: bring it close, park the call window, and put its notes beside it.
  useEffect(() => {
    if (!myCall || !user) return;
    const room = plan.rooms.find((r) => r.occupantIds.includes(user.id));
    if (!room) return;
    room.occupantIds.forEach((id) => {
      const name = names.get(id);
      if (name) attendeesRef.current.add(name);
    });
    if (callRoomRef.current?.id === room.id) return;
    callRoomRef.current = { id: room.id, name: room.name };
    sceneRef.current?.focusOn(room.x, room.z, 1.9);
    minimize();
    setNoteRoomId(room.id);
    setPanel("notes");
    setSelectedId(null);
  }, [myCall, plan, user, names, minimize]);

  const look = draft ?? office;
  const sceneLook: SceneLook = useMemo(
    () => ({
      theme: THEMES[look.theme],
      themeKey: look.theme,
      accent: look.accent,
      logo: look.logo,
      showName: look.showName,
      businessName: orgName,
    }),
    [look, orgName]
  );

  const groups: Group[] = useMemo(() => {
    const sorted = [...people].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
    const pick = (test: (p: WorldPerson) => boolean) => sorted.filter(test).map((p) => p.id);
    return [
      { title: "In a call", ids: pick((p) => p.presence === "in-call") },
      { title: "At their desks", ids: pick((p) => !["in-call", "away", "offline"].includes(p.presence)) },
      { title: "Away", ids: pick((p) => p.presence === "away") },
      { title: "Not in", ids: pick((p) => p.presence === "offline") },
    ];
  }, [people]);

  /* Same as Teams: /messages deep-links by conversation id, so the dm is
     resolved (or made) first. */
  const openDm = useCallback(
    async (targetUid: string) => {
      setMessageError(null);
      try {
        const result = await getOrCreateDmAction({ targetUid });
        if (result.success) router.push(`/messages?c=${result.conversationId}`);
        else setMessageError(result.error);
      } catch (err) {
        console.error("[Office] Could not open the conversation:", err);
        setMessageError("Could not open that conversation. Try again from Messages.");
      }
    },
    [router]
  );

  const saveLook = useCallback(async () => {
    if (!draft) return;
    setSavingLook(true);
    setLookError(null);
    try {
      const result = await saveOfficeSettingsAction(draft);
      if (result.success) {
        setOffice(draft);
        setDraft(null);
      } else setLookError(result.error);
    } catch (err) {
      console.error("[Office] Could not save the office's look:", err);
      setLookError("Could not save. Try again.");
    } finally {
      setSavingLook(false);
    }
  }, [draft]);

  const storedAvatar = user ? memberById.get(user.id)?.officeAvatar : undefined;
  const savedAvatar = useMemo(() => (user ? lookOf(user.id, storedAvatar) : null), [user, storedAvatar]);
  const closeAvatar = useCallback(() => {
    setAvatarDraft(null);
    setAvatarError(null);
    if (savedAvatar) sceneRef.current?.setViewerLook(savedAvatar);
    setPanel(null);
  }, [savedAvatar]);
  const saveAvatar = useCallback(async () => {
    if (!avatarDraft) return;
    setSavingAvatar(true);
    setAvatarError(null);
    try {
      const result = await saveOfficeAvatarAction(avatarDraft);
      if (result.success) {
        setAvatarDraft(null);
        setPanel(null);
        setNotice("Your avatar is saved.");
      } else setAvatarError(result.error);
    } catch (err) {
      console.error("[Office] Could not save the avatar:", err);
      setAvatarError("Could not save. Try again.");
    } finally {
      setSavingAvatar(false);
    }
  }, [avatarDraft]);

  const openPanel = useCallback((next: ToolPanel | null) => {
    setPanel(next);
    if (next) setSelectedId(null);
  }, []);
  const selectPerson = useCallback((id: string) => {
    setSelectedId(id);
    setPanel(null);
  }, []);

  // Escape closes whatever is open on the right.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setPanel(null);
      setSelectedId(null);
      sceneRef.current?.cancelWalk();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // A leave notification opens the office at HR (`/office?panel=hr`).
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("panel") === "hr") openPanel("hr");
  }, [openPanel]);

  // Where everyone has walked to, live; and where you have, shared as you go.
  useEffect(() => {
    if (!user?.orgId || !allowed) return;
    return subscribeToOfficeSpots(user.orgId, setSpots);
  }, [user?.orgId, allowed]);
  const orgForSpots = user?.orgId ?? null;
  const uidForSpots = user?.id ?? null;
  const shareSpot = useCallback(
    (spot: Omit<OfficeSpot, "at">) => {
      if (orgForSpots && uidForSpots) void saveOfficeSpot(orgForSpots, uidForSpots, spot);
    },
    [orgForSpots, uidForSpots]
  );

  const sceneCallbacks = useMemo(
    () => ({
      onSelectPerson: selectPerson,
      onSelectSeat: () => openPanel("seats"),
      onSeatState: setSeatState,
      onNotice: showNotice,
      // The HR desk's computer is HR itself; every other computer is someone's desktop.
      onComputer: (c: Computer) => (c.kind === "hr" ? openPanel("hr") : setComputer(c)),
      onMove: shareSpot,
    }),
    [selectPerson, openPanel, showNotice, shareSpot]
  );

  if (authLoading || (user?.orgId && allowed && members === null)) {
    return (
      <div className="flex min-h-[100dvh] w-full items-center justify-center bg-ground">
        <OrbitLoader />
      </div>
    );
  }
  if (!user) return null;

  if (!allowed) {
    return (
      <DashboardShell className="min-h-screen bg-ground text-ink">
        <AppHeader user={user} />
        <h1 className="mb-3 text-3xl font-light tracking-tight">Not available</h1>
        <p className="text-[13px] text-ink-dim">The office shows the team, and Teams hasn&apos;t been opened for you. Ask an owner in Admin Tools.</p>
      </DashboardShell>
    );
  }

  const selected = selectedId ? memberById.get(selectedId) ?? null : null;
  const selectedPresence = selected ? presenceOfMember(selected, now) : null;
  const selectedNote = selected ? statusMessageOf(selected, now) : null;
  const isSelf = selected?.id === user.id;
  const quiet = selected ? wantsQuiet(selected) : false;
  const cannotCall = !selected || isSelf || selectedPresence === "offline" || engaged;
  const lookDirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(office);
  const avatarDirty = avatarDraft !== null && JSON.stringify(avatarDraft) !== JSON.stringify(savedAvatar);
  const noteRoom: MeetingRoom | undefined = plan.rooms.find((r) => r.id === noteRoomId);
  const myDesk = plan.cubicles.find((c) => c.ownerId === user.id);
  const theme = THEMES[look.theme];
  const action = "flex h-9 items-center justify-center gap-2 rounded-lg bg-surface-control text-[12px] text-ink transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40";

  const goToRoom = (room: MeetingRoom) => {
    sceneRef.current?.walkTo(...room.door);
    setNoteRoomId(room.id);
    openPanel("notes");
  };
  const meetingRoom: MeetingRoom | undefined = plan.rooms.find((r) => r.id === meetingRoomId);
  const meetingPeople = people
    .filter((p) => p.id !== user.id)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }))
    .map((p) => ({ id: p.id, name: p.name, presence: p.presence, quiet: wantsQuiet(memberById.get(p.id) ?? {}) }));
  const meetingError = engaged
    ? "You're already in a call. Hang up first."
    : meetingRoom && meetingRoom.occupantIds.length > 0
      ? `A meeting is already running in ${meetingRoom.name}.`
      : null;
  const startMeeting = (room: MeetingRoom, ids: string[]) => {
    const invited = ids
      .map((id) => memberById.get(id))
      .filter((m): m is Member => !!m)
      .map((m) => ({ uid: m.id, name: memberDisplayName(m), photoURL: m.photoURL ?? null }));
    if (invited.length === 0) return;
    const [first, ...rest] = invited;
    callPerson({ ...first, invite: rest, officeRoom: room.id });
    sceneRef.current?.walkTo(...room.door);
    setPanel(null);
  };
  const goToHr = () => {
    sceneRef.current?.walkTo(...plan.hr.door);
    openPanel("hr");
  };

  const chooseChairIn = (roomId: string) => {
    const free = sceneRef.current?.seats().find((s) => s.seat.areaId === roomId && !s.occupiedBy);
    if (!free) {
      showNotice("Every chair in this room is taken.");
      return;
    }
    sceneRef.current?.selectSeat(free.seat.id);
    openPanel("seats");
  };

  return (
    <div
      className="fixed inset-0 overflow-hidden text-white"
      style={{ background: `radial-gradient(ellipse at 50% 48%, ${theme.backdrop[0]}, ${theme.backdrop[1]} 64%, ${theme.backdrop[2]})` }}
    >
      <OfficeWorld
        plan={plan}
        people={scenePeople}
        look={sceneLook}
        viewerId={user.id}
        viewerLook={avatarDraft}
        spots={spots}
        sceneRef={sceneRef}
        callbacks={sceneCallbacks}
      />

      {/* The app's own header, over the office. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 [&>*]:pointer-events-auto">
        <AppHeader user={user} variant="flush" />
      </div>

      {/* Where you are, and who else is. */}
      <header data-office-chrome="top" className="pointer-events-none absolute left-5 top-[8.25rem] z-20 sm:left-8 sm:top-24">
        <div className="pointer-events-auto flex items-center gap-3">
          <h1 className="text-3xl font-light tracking-tight text-white drop-shadow">{orgName ? `${orgName} office` : "Office"}</h1>
          {isOwner && !draft && (
            <button
              type="button"
              onClick={() => {
                setLookError(null);
                setDraft(office);
                setPanel(null);
                setSelectedId(null);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white ring-1 ring-white/15 transition-colors hover:bg-white/20"
              aria-label="Customise the office"
              title="Customise the office"
            >
              <Paintbrush className="h-4 w-4" />
            </button>
          )}
        </div>
        <p className="mt-1 text-[13px] font-light text-white/75 drop-shadow">
          {counts.here} {counts.here === 1 ? "person" : "people"} in
          {counts.inCall > 0 && ` · ${counts.inCall} in a call`}
          {counts.away > 0 && ` · ${counts.away} away`}
        </p>
        <div className="pointer-events-auto mt-2 flex items-center gap-1" role="group" aria-label="Emotes">
          {EMOTES.map((e) => (
            <button
              key={e.id}
              type="button"
              onClick={() => sceneRef.current?.emote(e.id)}
              title={e.label}
              aria-label={e.label}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-[16px] ring-1 ring-white/15 transition-transform hover:scale-110 hover:bg-white/20"
            >
              {e.glyph}
            </button>
          ))}
        </div>
      </header>

      {/* The panel on the right: customising, someone picked, or a tool. */}
      <aside className="absolute right-3 top-[8.25rem] z-20 flex max-h-[calc(100dvh-15rem)] sm:top-24 sm:max-h-[calc(100dvh-13rem)] w-[min(340px,calc(100vw-1.5rem))] flex-col gap-3 overflow-y-auto text-ink sm:right-5">
        {draft && (
          <div className={panelCard}>
            <OfficeCustomiser
              draft={draft}
              onChange={setDraft}
              onSave={() => void saveLook()}
              onCancel={() => setDraft(null)}
              saving={savingLook}
              error={lookError}
              dirty={lookDirty}
            />
          </div>
        )}

        {selected && selectedPresence && (
          <div className={panelCard}>
            <div className="flex items-center gap-3">
              <UserAvatar photoURL={selected.photoURL} name={memberDisplayName(selected)} size="lg" uid={selected.id} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-medium tracking-tight text-ink-strong">
                  {memberDisplayName(selected)}
                  {isSelf && <span className="font-normal text-ink-dim"> (you)</span>}
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-ink-muted">
                  <span className={cn("h-2 w-2 rounded-full", presenceTone(selectedPresence))} />
                  {presenceLabel(selectedPresence)}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedId(null)} className="rounded-lg px-2 py-1 text-ink-dim hover:bg-surface-hover hover:text-ink" aria-label="Close">
                ×
              </button>
            </div>
            {selectedNote && (
              <p className="mt-3 text-[13px] font-light leading-relaxed text-ink-muted">
                {selectedNote.outOfOffice && <span className="font-medium text-ink">Out of office. </span>}
                {selectedNote.text}
              </p>
            )}
            <div className="mt-4 grid grid-cols-2 gap-2">
              {!isSelf && (
                <button type="button" onClick={() => void openDm(selected.id)} className={action}>
                  <MessageSquare className="h-3.5 w-3.5" /> Message
                </button>
              )}
              {!isSelf && (
                <button
                  type="button"
                  disabled={cannotCall}
                  onClick={() => callPerson({ uid: selected.id, name: memberDisplayName(selected), photoURL: selected.photoURL ?? null })}
                  title={
                    engaged ? "You're already in a call" : selectedPresence === "offline" ? "They're not in right now" : quiet ? "They asked not to be disturbed" : undefined
                  }
                  className={action}
                >
                  <Phone className="h-3.5 w-3.5" /> Call
                </button>
              )}
              {!isSelf && selectedPresence !== "offline" && (
                <button type="button" onClick={() => sceneRef.current?.walkToPerson(selected.id)} className={action}>
                  <Footprints className="h-3.5 w-3.5" /> Walk over
                </button>
              )}
              {isSelf && (
                <button type="button" onClick={() => openPanel("avatar")} className={action}>
                  <Paintbrush className="h-3.5 w-3.5" /> My avatar
                </button>
              )}
              <button type="button" onClick={() => setProfileUid(selected.id)} className={action}>
                <UserRound className="h-3.5 w-3.5" /> Profile
              </button>
            </div>
            {quiet && !isSelf && selectedPresence !== "offline" && (
              <p className="mt-3 text-[12px] text-ink-dim">They asked not to be disturbed. A message may be kinder than a call.</p>
            )}
            {messageError && <p className="mt-3 text-[12px] text-orbit-red">{messageError}</p>}
          </div>
        )}

        {panel === "team" && (
          <Panel title="Team" onClose={() => setPanel(null)}>
            <nav aria-label="Who's in" className="flex flex-col gap-4">
              {groups.map((g) =>
                g.ids.length === 0 ? null : g.title === "Not in" ? (
                  <details key={g.title}>
                    <summary className="cursor-pointer list-none text-[12px] text-ink-dim transition-colors hover:text-ink">
                      {g.title} · {g.ids.length}
                    </summary>
                    <PeopleList ids={g.ids} people={peopleForList} selectedId={selectedId} onSelect={selectPerson} viewerId={user.id} />
                  </details>
                ) : (
                  <div key={g.title}>
                    <h3 className="text-[12px] text-ink-dim">
                      {g.title} · {g.ids.length}
                    </h3>
                    <PeopleList ids={g.ids} people={peopleForList} selectedId={selectedId} onSelect={selectPerson} viewerId={user.id} />
                  </div>
                )
              )}
              {people.length <= 1 && (
                <p className="text-[12px] text-ink-dim">It&apos;s just you for now. Invite your team in Admin Tools and their desks appear here.</p>
              )}
            </nav>
          </Panel>
        )}
        {panel === "spaces" && (
          <SpacesPanel
            rooms={plan.rooms}
            names={names}
            onGo={goToRoom}
            onNotes={(room) => {
              setNoteRoomId(room.id);
              openPanel("notes");
            }}
            onStart={(room) => {
              setMeetingRoomId(room.id);
              openPanel("meeting");
            }}
            cannotStart={engaged ? "You're already in a call" : null}
            onHr={goToHr}
            onLounge={() => {
              sceneRef.current?.walkTo(...plan.lounge.door);
              openPanel("break");
            }}
            onDesk={myDesk ? () => sceneRef.current?.takeSeat(`desk-${myDesk.index}`) : null}
            onClose={() => setPanel(null)}
          />
        )}
        {panel === "meeting" && meetingRoom && (
          <MeetingPanel
            key={meetingRoom.id}
            room={meetingRoom}
            people={meetingPeople}
            error={meetingError}
            onStart={(ids) => startMeeting(meetingRoom, ids)}
            onClose={() => setPanel(null)}
          />
        )}
        {panel === "hr" && <HrPanel viewerId={user.id} onClose={() => setPanel(null)} />}
        {panel === "minutes" && <MinutesPanel desk={desk} openId={minutesId} onOpen={setMinutesId} onClose={() => setPanel(null)} />}
        {panel === "tasks" && <TasksPanel desk={desk} setDesk={setDesk} onClose={() => setPanel(null)} onFocus={() => openPanel("focus")} />}
        {(panel === "focus" || panel === "break") && <TimerPanel kind={panel} timer={timer} sessions={desk.sessions} onClose={() => setPanel(null)} />}
        {panel === "notes" && noteRoom && (
          <NotesPanel room={noteRoom} desk={desk} setDesk={setDesk} onClose={() => setPanel(null)} onChooseChair={() => chooseChairIn(noteRoom.id)} />
        )}
        {panel === "avatar" && savedAvatar && (
          <AvatarPanel
            look={avatarDraft ?? savedAvatar}
            onChange={setAvatarDraft}
            onSave={() => void saveAvatar()}
            onClose={closeAvatar}
            saving={savingAvatar}
            dirty={avatarDirty}
            error={avatarError}
          />
        )}
        {panel === "seats" && (
          <SeatsPanel
            seats={sceneRef.current?.seats() ?? []}
            selected={seatState.selected}
            seated={seatState.seated}
            names={names}
            viewerId={user.id}
            onSelect={(id) => sceneRef.current?.selectSeat(id)}
            onSit={(id) => {
              sceneRef.current?.takeSeat(id);
              setPanel(null);
            }}
            onStand={() => sceneRef.current?.standUp()}
            onClose={() => setPanel(null)}
          />
        )}
        {deskError && ["tasks", "notes", "focus", "break"].includes(panel ?? "") && <p className="px-1 text-[12px] text-orbit-red">{deskError}</p>}
      </aside>

      {/* Sit or stand, just above the dock. */}
      <button
        type="button"
        onClick={() => {
          if (seatState.seated) sceneRef.current?.standUp();
          else if (seatState.pending) sceneRef.current?.cancelWalk();
          else if (seatState.selected) sceneRef.current?.takeSeat(seatState.selected);
          else openPanel("seats");
        }}
        className="absolute bottom-[6.5rem] left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full bg-violet-600 px-5 py-2.5 text-[13px] font-semibold text-white shadow-lg ring-1 ring-white/20 transition-colors hover:bg-violet-500"
      >
        {seatState.seated ? "Stand up" : seatState.pending ? "Cancel" : "Sit down"}
      </button>

      {/* The dock. */}
      <nav
        data-office-chrome="bottom"
        aria-label="Office tools"
        className="absolute bottom-5 left-1/2 z-20 flex max-w-[calc(100vw-1rem)] -translate-x-1/2 gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-2xl bg-surface-card/95 p-1.5 text-ink shadow-raised ring-1 ring-line/[0.08] backdrop-blur"
      >
        {DOCK.map(({ id, label, icon: Icon }) => {
          const active = panel === id || (id === "focus" && panel === "break");
          const running = id === "focus" ? timer.left : null;
          return (
            <button
              key={id}
              type="button"
              onClick={() => openPanel(active ? null : id)}
              aria-pressed={active}
              className={cn(
                "flex min-w-[4.25rem] flex-col items-center gap-1 rounded-xl px-2 py-2 text-[11px] transition-colors sm:min-w-[4.75rem]",
                active ? "bg-surface-control text-ink-strong" : "text-ink-muted hover:bg-surface-hover hover:text-ink"
              )}
            >
              <Icon className="h-5 w-5" />
              <span className={cn(running && "tabular-nums text-orbit-teal")}>{running ?? label}</span>
            </button>
          );
        })}
      </nav>

      {/* Zoom. */}
      <div className="absolute bottom-6 right-4 z-20 hidden flex-col gap-1 rounded-xl bg-surface-card/95 p-1 text-ink shadow-raised ring-1 ring-line/[0.08] sm:flex">
        {[
          { label: "Zoom in", icon: Plus, run: () => sceneRef.current?.zoomBy(1.2) },
          { label: "Zoom out", icon: Minus, run: () => sceneRef.current?.zoomBy(1 / 1.2) },
          { label: "Fit the office", icon: Maximize2, run: () => sceneRef.current?.resetView() },
          { label: fullScreen ? "Leave full screen" : "Full screen", icon: fullScreen ? Minimize : Expand, run: toggleFullScreen },
        ].map(({ label, icon: Icon, run }) => (
          <button key={label} type="button" onClick={run} aria-label={label} title={label} className="flex h-9 w-9 items-center justify-center rounded-lg transition-colors hover:bg-surface-hover">
            <Icon className="h-4 w-4" />
          </button>
        ))}
      </div>

      <p className="absolute bottom-7 left-5 z-10 hidden text-[12px] leading-relaxed text-white/65 lg:block">
        Click to walk or pick a chair · Drag to look around
        <br />W A S D to walk · Scroll to zoom
      </p>

      {notice && (
        <div role="status" className="absolute bottom-40 left-1/2 z-30 -translate-x-1/2 rounded-2xl bg-surface-card/95 px-4 py-2.5 text-center text-[13px] text-ink shadow-raised ring-1 ring-line/[0.08]">
          {notice}
        </div>
      )}

      {computer && (
        <OfficeComputer
          label={computer.label}
          owner={
            computer.ownerId && memberById.get(computer.ownerId)
              ? { id: computer.ownerId, name: memberDisplayName(memberById.get(computer.ownerId)!), photoURL: memberById.get(computer.ownerId)!.photoURL ?? null }
              : null
          }
          viewerId={user.id}
          accent={look.accent}
          businessName={orgName}
          canOpen={(page) => canOpenPage(user, page) && (page !== "desk" || isDeskOrg(user.orgId))}
          desk={desk}
          setDesk={setDesk}
          onClose={() => setComputer(null)}
        />
      )}

      {user.orgId && (
        <MemberProfile
          member={profileUid ? memberById.get(profileUid) ?? null : null}
          onClose={() => setProfileUid(null)}
          viewer={{ id: user.id, orgId: user.orgId }}
          onMessage={openDm}
        />
      )}
    </div>
  );
}
