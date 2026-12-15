"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronRight, Eraser, Hash, Plus, ScrollText, Search, Users, X } from "lucide-react";
import { TownHallAvatar } from "@/components/messages/town-hall-avatar";
import {
  conversationCleared,
  conversationMentionsYou,
  conversationTitle,
  conversationUnread,
} from "@/lib/messages/summary";
import {
  presenceLine,
  presenceOfMember,
  presenceTone,
  statusMessageOf,
} from "@/lib/members/presence";
import { groupCallLive } from "@/lib/calls/access";
import { useNow } from "@/hooks/use-now";
import { UserAvatar } from "@/components/ui/user-avatar";
import { useMemberRank } from "@/hooks/use-member-rank";
import { RANK_LABEL, type Rank } from "@/lib/members/rank";
import { cn } from "@/lib/utils/classnames";
import { GlassSurface } from "@/components/ui/glass-surface";
import { DepartmentIcon, departmentShade, tintStyle } from "@/components/ui/department-glass";
import type { TeamChannels } from "@/lib/messages/teams";
import type { DepartmentTint } from "@/lib/members/department-tint";
import { TOWN_HALL_NAME, type Conversation } from "@/types/message";
import type { Member } from "@/types/member";

/* ------------------------------------------------------------------ */
/*  Conversation list                                                  */
/*                                                                     */
/*  The left rail, in two tabs and three sections.                     */
/*                                                                     */
/*  The sections are the design. One undifferentiated column of rows   */
/*  is what made this read as a list of records rather than a place    */
/*  you talk to people — Town Hall, a colleague, and a project group   */
/*  are three different kinds of thing, and the rail now says so       */
/*  before the reader has to work it out from the icons.               */
/*                                                                     */
/*  PEOPLE is the live org directory, the same `subscribeToMembers-    */
/*  ByOrg` the dashboard and the Personnel Network use.                */
/*                                                                     */
/*  It renders and reports clicks. Selection, tab, and the dm/group    */
/*  round trips all live on the page, so this component holds no state */
/*  that could disagree with what the thread pane is showing — the     */
/*  search box is the one exception, and it is nobody else's business. */
/* ------------------------------------------------------------------ */

export type ConversationTab = "chats" | "teams" | "people";

/** A team as the Teams tab draws it: a department, with its colour and mark. */
export interface RailTeam {
  id: string;
  name: string;
  tint: DepartmentTint;
  icon: string | null;
}

interface ConversationListProps {
  viewerUid: string;
  /** The org directory, for resolving dm titles, faces and presence. */
  members: Member[];
  /** The directory without the viewer, in the order People should show. */
  people: Member[];
  /** Each person's department shade, by uid. Anyone missing is in no department. */
  shades: ReadonlyMap<string, DepartmentTint>;
  townHallId: string | null;
  townHall: Conversation | null;
  /** Dms and groups, newest activity first. */
  threads: Conversation[];
  selectedId: string | null;
  tab: ConversationTab;
  /** Uid of the person whose dm is currently being opened. */
  opening: string | null;
  onTabChange: (tab: ConversationTab) => void;
  onSelect: (conversationId: string) => void;
  /** A row in People starts the conversation — that is what People is for. */
  onOpenDm: (uid: string) => void;
  /** The picture, and only the picture, opens the person. */
  onOpenProfile: (uid: string) => void;
  onCreateGroup: () => void;
  /** Clears a thread from THIS person's rail. Never deletes anything. */
  onClearConversation: (conversationId: string) => void;
  /** The teams this person can see, each with its channels. */
  teams: TeamChannels<RailTeam>[];
  /** Opens the new-channel dialog, aimed at one team or at the first. */
  onCreateChannel: (departmentId: string | null) => void;
  /** False until the teams are known, so nobody is told they have none. */
  teamsReady: boolean;
  /** Visibility per breakpoint is the page's call — see `/messages`. */
  className?: string;
}

export function ConversationList({
  viewerUid,
  members,
  people,
  shades,
  townHallId,
  townHall,
  threads,
  selectedId,
  tab,
  opening,
  onTabChange,
  onSelect,
  onOpenDm,
  onOpenProfile,
  onCreateGroup,
  onClearConversation,
  teams,
  onCreateChannel,
  teamsReady,
  className,
}: ConversationListProps) {
  const [search, setSearch] = useState("");
  /* Which teams have their archived channels showing. Nobody else's
     business, like the search box. */
  const [showArchived, setShowArchived] = useState<ReadonlySet<string>>(new Set());

  /* Presence expires on its own, so it needs a clock rather than a
     re-render from somewhere else. */
  const now = useNow();

  const presenceFor = (member?: Member): RowPresence | null =>
    member
      ? { tone: presenceTone(presenceOfMember(member, now)), label: presenceLine(member, now) }
      : null;

  const liveNames = useMemo(
    () => Object.fromEntries(members.map((m) => [m.id, m.name])),
    [members]
  );

  const directory = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const rankOf = useMemberRank();

  const needle = search.trim().toLowerCase();

  /* Titles are resolved once here rather than twice — for the filter and
     again for the row. */
  const titled = useMemo(
    () =>
      threads.map((conversation) => ({
        conversation,
        title: conversationTitle(conversation, viewerUid, liveNames),
      })),
    [threads, viewerUid, liveNames]
  );

  /* Cleared threads leave the rail until somebody writes in them
     again — see `conversationCleared`. Filtered before the search so a
     query cannot resurrect one. */
  const present = titled.filter(
    (t) => !conversationCleared(t.conversation, viewerUid)
  );

  const visible = needle
    ? present.filter((t) => t.title.toLowerCase().includes(needle))
    : present;

  const dms = visible.filter((t) => t.conversation.type === "dm");
  const groups = visible.filter((t) => t.conversation.type === "group");

  const townHallVisible =
    !needle || (townHall?.name || TOWN_HALL_NAME).toLowerCase().includes(needle);

  const visiblePeople = needle
    ? people.filter((m) => m.name.toLowerCase().includes(needle))
    : people;

  /* A team matches by its own name (all its channels show) or by the
     names of the channels in it. */
  const visibleTeams = needle
    ? teams
        .map((group) =>
          group.team.name.toLowerCase().includes(needle)
            ? group
            : {
                ...group,
                channels: group.channels.filter((c) =>
                  (c.name ?? "").toLowerCase().includes(needle)
                ),
                archived: group.archived.filter((c) =>
                  (c.name ?? "").toLowerCase().includes(needle)
                ),
              }
        )
        .filter((group) => group.channels.length > 0 || group.archived.length > 0)
    : teams;

  const teamsUnread = teams.some((group) => group.unread);

  const nothingFound =
    tab === "chats"
      ? !townHallVisible && dms.length === 0 && groups.length === 0
      : tab === "teams"
        ? needle !== "" && visibleTeams.length === 0
        : visiblePeople.length === 0;

  return (
    <GlassSurface
      role="navigation"
      aria-label="Conversations"
      fallback="material-fog [--fog-base:var(--surface-sunken)]"
      tint="surface-sunken"
      className={cn(
        "w-full shrink-0 flex-col overflow-hidden rounded-2xl border border-line/[0.06] shadow-raised ring-1 ring-line/5 sm:flex sm:w-[17.5rem]",
        className
      )}
    >
      {/* ── Tabs ───────────────────────────────────────────────── */}
      <div
        role="tablist"
        aria-label="Conversations and people"
        className="flex shrink-0 gap-1 p-2"
      >
        {(["chats", "teams", "people"] as ConversationTab[]).map((name) => (
          <button
            key={name}
            role="tab"
            aria-selected={tab === name}
            onClick={() => onTabChange(name)}
            className={cn(
              "relative flex-1 rounded-lg py-2 text-[12px] transition-all duration-200",
              tab === name
                ? "bg-surface-control text-ink shadow-card ring-1 ring-line/[0.06]"
                : "text-ink-dim hover:bg-surface-card hover:text-ink-muted"
            )}
          >
            {name}
            {/* Channels stay out of the header's message badge — a team's
                chatter is not addressed to you — so this dot is how an
                unread channel gets noticed from another tab. */}
            {name === "teams" && teamsUnread && tab !== "teams" && (
              <span
                aria-label="Unread channels"
                className="absolute right-2 top-1.5 h-1.5 w-1.5 rounded-full bg-orbit-red"
              />
            )}
          </button>
        ))}
      </div>

      {/* ── Search ─────────────────────────────────────────────── */}
      <div className="shrink-0 px-2 pb-2">
        <div className="flex items-center gap-2 rounded-lg bg-surface-card px-2.5 py-2 ring-1 ring-inset ring-line/[0.05] transition-shadow focus-within:ring-line/[0.14]">
          <Search className="h-3 w-3 shrink-0 text-ink-faint" aria-hidden />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={SEARCH_LABEL[tab]}
            aria-label={SEARCH_LABEL[tab]}
            className="min-w-0 flex-1 bg-transparent text-[12px] text-ink placeholder:text-ink-dim focus-visible:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear search"
              className="shrink-0 text-ink-faint transition-colors hover:text-ink"
            >
              <X className="h-3 w-3" aria-hidden />
            </button>
          )}
        </div>
      </div>

      {/* ── List ───────────────────────────────────────────────── */}
      <div className="custom-scrollbar flex-1 overflow-y-auto px-2 pb-2">
        {nothingFound && (
          <p className="px-2.5 py-10 text-center text-[12px] text-ink-dim">
            {needle ? `Nothing matching “${search.trim()}”` : "Nobody else here yet"}
          </p>
        )}

        {tab === "teams" ? (
          !teamsReady ? (
            <p className="px-2.5 py-10 text-center text-[12px] text-ink-dim">Loading teams…</p>
          ) : teams.length === 0 ? (
            <p className="px-2.5 py-10 text-center text-[12px] leading-relaxed text-ink-dim">
              You&apos;re not in a team yet. Teams are the workspace&apos;s departments —
              once you&apos;re filed in one, its channels show up here.
            </p>
          ) : (
            visibleTeams.map((group) => {
              const archivedOpen = showArchived.has(group.team.id) || needle !== "";
              return (
                <section
                  key={group.team.id}
                  style={tintStyle(group.team.tint)}
                  className="mb-2 mt-2 first:mt-0"
                >
                  <div className="flex items-center gap-2.5 px-2.5 pb-1.5 pt-1">
                    <DepartmentIcon icon={group.team.icon} className="h-6 w-6 rounded-[8px]" />
                    <h3 className="min-w-0 flex-1 truncate text-[12px] font-medium text-ink-muted">
                      {group.team.name}
                    </h3>
                    <button
                      type="button"
                      onClick={() => onCreateChannel(group.team.id)}
                      title={`New channel in ${group.team.name}`}
                      aria-label={`New channel in ${group.team.name}`}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-ink-faint transition-colors hover:bg-surface-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                    >
                      <Plus className="h-3 w-3" aria-hidden />
                    </button>
                  </div>

                  <ul className="flex flex-col gap-0.5">
                    {group.channels.length === 0 && (
                      <li className="px-2.5 py-1.5 text-[12px] text-ink-dim">No channels yet</li>
                    )}
                    {group.channels.map((channel) => (
                      <ConversationRow
                        key={channel.id}
                        title={channel.name ?? "Channel"}
                        preview={
                          channel.lastMessagePreview ??
                          channel.description ??
                          "No messages yet"
                        }
                        previewStyle={channel.lastMessagePreview ? "text" : "label"}
                        selected={selectedId === channel.id}
                        unread={conversationUnread(channel, viewerUid)}
                        mentioned={conversationMentionsYou(channel, viewerUid)}
                        onClick={() => onSelect(channel.id)}
                        icon={<Hash className="h-3.5 w-3.5 text-[rgb(var(--tint))]" aria-hidden />}
                      />
                    ))}
                  </ul>

                  {group.archived.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setShowArchived((prev) => {
                            const next = new Set(prev);
                            if (next.has(group.team.id)) next.delete(group.team.id);
                            else next.add(group.team.id);
                            return next;
                          })
                        }
                        aria-expanded={archivedOpen}
                        className="mt-1 flex items-center gap-1 px-2.5 py-1 text-[11px] text-ink-dim transition-colors hover:text-ink-muted"
                      >
                        <ChevronRight
                          className={cn("h-3 w-3 transition-transform", archivedOpen && "rotate-90")}
                          aria-hidden
                        />
                        {group.archived.length} archived
                      </button>
                      {archivedOpen && (
                        <ul className="flex flex-col gap-0.5 opacity-70">
                          {group.archived.map((channel) => (
                            <ConversationRow
                              key={channel.id}
                              title={channel.name ?? "Channel"}
                              preview="Archived"
                              selected={selectedId === channel.id}
                              unread={false}
                              onClick={() => onSelect(channel.id)}
                              icon={<Hash className="h-3.5 w-3.5 text-ink-faint" aria-hidden />}
                            />
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                </section>
              );
            })
          )
        ) : tab === "chats" ? (
          <>
            {townHallVisible && townHall !== undefined && (
              <Section label="Pinned">
                {/* Always present — Town Hall is the one thread nobody
                    joins or leaves. */}
                <ConversationRow
                  title={townHall?.name || TOWN_HALL_NAME}
                  preview={
                    townHall?.lastMessagePreview ?? `${members.length} in the workspace`
                  }
                  previewStyle={townHall?.lastMessagePreview ? "text" : "label"}
                  selected={selectedId === townHallId}
                  unread={townHall ? conversationUnread(townHall, viewerUid) : false}
                  mentioned={townHall ? conversationMentionsYou(townHall, viewerUid) : false}
                  onClick={() => townHallId && onSelect(townHallId)}
                  picture={
                    <TownHallAvatar
                      photoURL={townHall?.photoURL}
                      name={townHall?.name || TOWN_HALL_NAME}
                    />
                  }
                />
              </Section>
            )}

            {dms.length > 0 && (
              <Section label="Direct">
                {dms.map(({ conversation, title }) => {
                  const partnerUid = conversation.participantIds?.find(
                    (id) => id !== viewerUid
                  );
                  const partner = partnerUid ? directory.get(partnerUid) : undefined;

                  return (
                    <ConversationRow
                      key={conversation.id}
                      title={title}
                      preview={conversation.lastMessagePreview ?? "No messages yet"}
                      previewStyle={
                        conversation.lastMessagePreview ? "text" : "label"
                      }
                      selected={selectedId === conversation.id}
                      unread={conversationUnread(conversation, viewerUid)}
                      mentioned={conversationMentionsYou(conversation, viewerUid)}
                      onClick={() => onSelect(conversation.id)}
                      avatar={{ name: title, photoURL: partner?.photoURL, rank: rankOf(partner) }}
                      presence={presenceFor(partner)}
                      shade={partnerUid ? shades.get(partnerUid) : undefined}
                      onAvatarClick={
                        partnerUid ? () => onOpenProfile(partnerUid) : undefined
                      }
                      onClear={() => onClearConversation(conversation.id)}
                    />
                  );
                })}
              </Section>
            )}

            {groups.length > 0 && (
              <Section label="Groups">
                {groups.map(({ conversation, title }) => (
                  <ConversationRow
                    key={conversation.id}
                    title={title}
                    preview={conversation.lastMessagePreview ?? "No messages yet"}
                    previewStyle={conversation.lastMessagePreview ? "text" : "label"}
                    selected={selectedId === conversation.id}
                    unread={conversationUnread(conversation, viewerUid)}
                    mentioned={conversationMentionsYou(conversation, viewerUid)}
                    onClick={() => onSelect(conversation.id)}
                    onClear={() => onClearConversation(conversation.id)}
                    icon={<Users className="h-3.5 w-3.5 text-ink-muted" aria-hidden />}
                    /* Nothing rings for a group call, so this pill is
                       how one reaches somebody who is looking at another
                       thread. It costs no new listener: the rail is
                       already watching these documents, and the call
                       lives on them. */
                    live={groupCallLive(conversation.activeCall, now)}
                  />
                ))}
              </Section>
            )}
          </>
        ) : (
          visiblePeople.length > 0 && (
            <Section label={`${visiblePeople.length} in the workspace`}>
              {visiblePeople.map((member) => (
                <ConversationRow
                  key={member.id}
                  title={member.name}
                  /* What they said about where they are beats their
                     job title — it is the thing that changes whether
                     you message them now. */
                  preview={statusPreview(member, now) ?? (member.roleDescriptor || RANK_LABEL[rankOf(member)])}
                  selected={false}
                  unread={false}
                  busy={opening === member.id}
                  onClick={() => onOpenDm(member.id)}
                  onAvatarClick={() => onOpenProfile(member.id)}
                  avatar={{ name: member.name, photoURL: member.photoURL, rank: rankOf(member) }}
                  presence={presenceFor(member)}
                  shade={shades.get(member.id)}
                />
              ))}
            </Section>
          )
        )}
      </div>

      {/* ── New channel ────────────────────────────────────────── */}
      {tab === "teams" && teams.length > 0 && (
        <div className="shrink-0 border-t border-line/[0.05] p-2">
          {/* Anyone in a team may open a channel in it — see
              `canCreateChannel`. */}
          <button
            type="button"
            onClick={() => onCreateChannel(null)}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-surface-control py-2.5 text-[12px] text-ink-muted ring-1 ring-inset ring-line/[0.06] transition-colors hover:bg-surface-hover hover:text-ink"
          >
            <Plus className="h-3 w-3" aria-hidden />
            New channel
          </button>
        </div>
      )}

      {/* ── New group ──────────────────────────────────────────── */}
      {tab === "chats" && (
        <div className="shrink-0 border-t border-line/[0.05] p-2">
          {/* No approval and no role check — any member may start a
              group, the same way any member may ring a colleague. */}
          <button
            type="button"
            onClick={onCreateGroup}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-surface-control py-2.5 text-[12px] text-ink-muted ring-1 ring-inset ring-line/[0.06] transition-colors hover:bg-surface-hover hover:text-ink"
          >
            <Plus className="h-3 w-3" aria-hidden />
            New group
          </button>
        </div>
      )}

      {/* ── Transcripts ────────────────────────────────────────── */}
      {/* Calls start from these threads, so their written records are
          reached from here rather than from a slot in the nav bar. */}
      <div className="shrink-0 border-t border-line/[0.05] p-2">
        <Link
          href="/transcripts"
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <ScrollText className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="flex-1">Transcripts</span>
          <ChevronRight className="h-3 w-3 shrink-0 text-ink-faint" aria-hidden />
        </Link>
      </div>
    </GlassSurface>
  );
}

/** A person's status message for a one-line preview, or null. */
function statusPreview(member: Member, now: number): string | null {
  const note = statusMessageOf(member, now);
  if (!note) return null;
  if (note.outOfOffice) return note.text ? `Out of office · ${note.text}` : "Out of office";
  return note.text;
}

const SEARCH_LABEL: Record<ConversationTab, string> = {
  chats: "Search chats",
  teams: "Search channels",
  people: "Search people",
};

/* ------------------------------------------------------------------ */

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="mb-1 mt-2 first:mt-0">
      <h3 className="px-2.5 pb-1.5 text-[12px] text-ink-dim">
        {label}
      </h3>
      <ul className="flex flex-col gap-0.5">{children}</ul>
    </section>
  );
}

/** The dot's colour, and what it means in words for hover and screen readers. */
interface RowPresence {
  tone: string;
  label: string;
}

interface ConversationRowProps {
  title: string;
  preview: string;
  selected: boolean;
  unread: boolean;
  /** Somebody named the viewer here since they last read it. */
  mentioned?: boolean;
  busy?: boolean;
  onClick: () => void;
  icon?: React.ReactNode;
  /** Drawn in place of the icon tile, when the row has a picture of its own. */
  picture?: React.ReactNode;
  avatar?: { name: string; photoURL?: string | null; rank?: Rank };
  /** The presence dot, or null for none. */
  presence?: RowPresence | null;
  /** A call is running in this thread right now. */
  live?: boolean;
  /** The person's department colour, worn as the same light shade their Teams card has. */
  shade?: DepartmentTint | null;
  /**
   * `label` is the mono-uppercase treatment the rest of the app uses for
   * system text — right for a role descriptor. A message preview is
   * somebody's actual sentence, and setting it in caps mono makes it
   * read as machine output rather than as something a person said.
   */
  previewStyle?: "label" | "text";
  /**
   * Opens the person, from the picture alone.
   *
   * The row itself keeps its own job — start the conversation. The face
   * is the only part that means "who is this", so it is the only part
   * that answers it.
   */
  onAvatarClick?: () => void;
  /**
   * Clears this thread from the rail. Omitted for Town Hall and for
   * People rows, neither of which is a thread you can put down.
   */
  onClear?: () => void;
}

function ConversationRow({
  title,
  preview,
  selected,
  unread,
  mentioned = false,
  busy = false,
  onClick,
  icon,
  picture,
  avatar,
  presence,
  live = false,
  shade = null,
  previewStyle = "label",
  onAvatarClick,
  onClear,
}: ConversationRowProps) {
  const tinted = departmentShade(shade);

  const face = (
    <span className="relative block">
      {avatar ? (
        <UserAvatar size="sm" name={avatar.name} photoURL={avatar.photoURL} rank={avatar.rank} />
      ) : picture ? (
        picture
      ) : (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-surface-control ring-1 ring-line/[0.06]">
          {icon}
        </span>
      )}
      {presence && (
        <span
          className={cn(
            "absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-surface-sunken",
            presence.tone
          )}
          title={presence.label}
          role="img"
          aria-label={presence.label}
        />
      )}
    </span>
  );

  return (
    /* A li holding two buttons rather than one button — a control inside
       a control is invalid, and the picture and the row do different
       things. */
    <li
      style={tinted.style}
      className={cn(
        "group/row relative flex items-center gap-3 rounded-xl px-2.5 py-2.5 transition-all duration-200",
        busy && "opacity-50",
        selected
          ? "bg-surface-control shadow-card ring-1 ring-inset ring-line/[0.08]"
          : "hover:bg-surface-card",
        /* After the selected ring, so the department's colour wins the rim. */
        shade && cn("ring-1 ring-inset", tinted.className)
      )}
    >
      {onAvatarClick ? (
        <button
          type="button"
          onClick={onAvatarClick}
          disabled={busy}
          title={`View ${title}`}
          aria-label={`View ${title}`}
          className="shrink-0 rounded-xl transition-transform duration-200 hover:-translate-y-[2px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          {face}
        </button>
      ) : (
        face
      )}

      <button
        type="button"
        onClick={onClick}
        disabled={busy}
        aria-current={selected ? "page" : undefined}
        className="min-w-0 flex-1 text-left focus-visible:outline-none"
      >
        <span
          className={cn(
            "block truncate text-[13px] tracking-tight",
            unread ? "font-semibold text-ink-strong" : "font-medium text-ink"
          )}
        >
          {title}
        </span>
        <span
          className={cn(
            "mt-0.5 block truncate",
            previewStyle === "label" || busy
              ? "text-[12px] text-ink-dim"
              : "text-[11px] leading-snug",
            previewStyle === "text" && !busy && (unread ? "text-ink-muted" : "text-ink-dim")
          )}
        >
          {busy ? "Opening…" : preview}
        </span>
      </button>

      {/* Louder than the unread dot, and deliberately so: an unread
          message will still be there in an hour and a call will not. */}
      {live && (
        <span
          aria-label="Call in progress"
          className="flex shrink-0 items-center gap-1.5 rounded-md bg-orbit-green/15 px-1.5 py-0.5 text-[12px] text-orbit-green ring-1 ring-inset ring-orbit-green/25"
        >
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping [animation-iteration-count:3] [animation-fill-mode:forwards] rounded-full bg-orbit-green opacity-75" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-orbit-green" />
          </span>
          Live
        </span>
      )}

      {/* One dot, no count. A number here would need a per-thread read of
          the messages nobody has opened, which is the read the
          denormalized trio exists to avoid. */}
      {mentioned ? (
        <span
          aria-label="You were mentioned"
          title="You were mentioned"
          className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-orbit-red px-1 text-[10px] font-semibold leading-none text-white"
        >
          @
        </span>
      ) : (
        unread && (
          <span aria-label="Unread" className="h-2 w-2 shrink-0 rounded-full bg-orbit-red" />
        )
      )}

      {/* Quiet until the row is under the cursor or the keyboard, so a
          column of rails is not a column of buttons. Reachable by tab
          either way — `focus-within` on the row brings it up. */}
      {onClear && (
        <button
          type="button"
          onClick={onClear}
          title="Clear this chat"
          aria-label={`Clear ${title} from your chats`}
          className="shrink-0 rounded-md p-1 text-ink-faint opacity-0 transition-opacity hover:bg-surface-hover hover:text-ink focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus group-hover/row:opacity-100"
        >
          <Eraser className="h-3 w-3" aria-hidden />
        </button>
      )}
    </li>
  );
}
