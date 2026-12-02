import type { Conversation } from "@/types/message";
import { isOverseerRole } from "@/lib/messages/access";
import { conversationUnread } from "@/lib/messages/summary";

/* ------------------------------------------------------------------ */
/*  Teams and their channels                                           */
/*                                                                     */
/*  The Teams tab's arrangement: each team the viewer can see, its     */
/*  live channels under it with General first, and the archived ones   */
/*  set aside. Pure, so the tab and anything else that counts unread   */
/*  channels agree about which channels a person has.                  */
/* ------------------------------------------------------------------ */

export interface TeamRef {
  id: string;
  name: string;
}

export interface TeamChannels<T extends TeamRef = TeamRef> {
  team: T;
  /** Live channels, General first, then by name. */
  channels: Conversation[];
  /** Archived channels, newest first. Readable, closed to posts. */
  archived: Conversation[];
  /** Whether any live channel here is waiting on the viewer. */
  unread: boolean;
  /** Whether this is the viewer's own team. */
  own: boolean;
}

export interface TeamViewer {
  uid: string;
  role: string | null;
  departmentId: string | null;
}

/**
 * Groups channels under the teams the viewer can see.
 *
 * Someone filed in a team sees that team. An Owner or Executive sees
 * every team, including one whose General nobody has opened yet — the
 * team is there even when its channels are not, and an empty team
 * listed is how they find out it is quiet.
 *
 * Channels whose team no longer exists are dropped: there is nowhere to
 * hang them, and nobody below an Owner could read them anyway.
 */
export function groupChannelsByTeam<T extends TeamRef>(
  channels: readonly Conversation[],
  teams: readonly T[],
  viewer: TeamViewer
): TeamChannels<T>[] {
  const overseer = isOverseerRole(viewer.role);
  const visible = overseer ? teams : teams.filter((t) => t.id === viewer.departmentId);

  const byTeam = new Map<string, Conversation[]>();
  for (const channel of channels) {
    if (channel.type !== "channel" || !channel.departmentId) continue;
    const list = byTeam.get(channel.departmentId) ?? [];
    list.push(channel);
    byTeam.set(channel.departmentId, list);
  }

  return visible
    .map((team) => {
      const all = byTeam.get(team.id) ?? [];
      const live = all
        .filter((c) => !c.archivedAt)
        .sort((a, b) => {
          if (a.isDefaultChannel !== b.isDefaultChannel) return a.isDefaultChannel ? -1 : 1;
          return (a.name ?? "").localeCompare(b.name ?? "");
        });
      const archived = all
        .filter((c) => c.archivedAt)
        .sort((a, b) => (b.archivedAt?.toMillis?.() ?? 0) - (a.archivedAt?.toMillis?.() ?? 0));

      return {
        team,
        channels: live,
        archived,
        unread: live.some((c) => conversationUnread(c, viewer.uid)),
        own: team.id === viewer.departmentId,
      };
    })
    .sort((a, b) => {
      if (a.own !== b.own) return a.own ? -1 : 1;
      return a.team.name.localeCompare(b.team.name);
    });
}
