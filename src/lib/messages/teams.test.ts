import { describe, expect, it } from "vitest";
import { groupChannelsByTeam } from "@/lib/messages/teams";
import type { Conversation } from "@/types/message";

const ts = (ms: number) => ({ toMillis: () => ms }) as unknown as Conversation["lastMessageAt"];

const channel = (over: Partial<Conversation>): Conversation =>
  ({
    id: over.id ?? "c",
    orgId: "org",
    type: "channel",
    name: "x",
    participantIds: [],
    participantNames: {},
    createdBy: "u",
    createdAt: ts(0),
    lastMessageAt: null,
    lastMessagePreview: null,
    lastMessageBy: null,
    lastReadAt: {},
    departmentId: "design",
    isDefaultChannel: false,
    archivedAt: null,
    ...over,
  }) as Conversation;

const TEAMS = [
  { id: "sales", name: "Sales" },
  { id: "design", name: "Design" },
  { id: "ops", name: "Ops" },
];

describe("grouping channels by team", () => {
  it("shows a member only their own team", () => {
    const groups = groupChannelsByTeam([channel({})], TEAMS, {
      uid: "me",
      role: "MEMBER",
      departmentId: "design",
    });
    expect(groups.map((g) => g.team.id)).toEqual(["design"]);
  });

  it("shows an owner every team, their own first, the rest by name", () => {
    const groups = groupChannelsByTeam([], TEAMS, {
      uid: "me",
      role: "OWNER",
      departmentId: "sales",
    });
    expect(groups.map((g) => g.team.id)).toEqual(["sales", "design", "ops"]);
  });

  it("puts General first, then the rest by name, and sets archived aside", () => {
    const groups = groupChannelsByTeam(
      [
        channel({ id: "b", name: "Brand" }),
        channel({ id: "g", name: "General", isDefaultChannel: true }),
        channel({ id: "a", name: "Assets" }),
        channel({ id: "old", name: "Old", archivedAt: ts(5) }),
      ],
      TEAMS,
      { uid: "me", role: "MEMBER", departmentId: "design" }
    );
    expect(groups[0].channels.map((c) => c.id)).toEqual(["g", "a", "b"]);
    expect(groups[0].archived.map((c) => c.id)).toEqual(["old"]);
  });

  it("marks a team unread only for live channels someone else wrote in", () => {
    const unreadLive = channel({ id: "u", lastMessageAt: ts(10), lastMessageBy: "them" });
    const mine = channel({ id: "m", lastMessageAt: ts(10), lastMessageBy: "me" });
    const archived = channel({
      id: "x",
      lastMessageAt: ts(10),
      lastMessageBy: "them",
      archivedAt: ts(11),
    });
    const viewer = { uid: "me", role: "MEMBER", departmentId: "design" };

    expect(groupChannelsByTeam([unreadLive], TEAMS, viewer)[0].unread).toBe(true);
    expect(groupChannelsByTeam([mine, archived], TEAMS, viewer)[0].unread).toBe(false);
  });

  it("shows someone in no team nothing", () => {
    expect(
      groupChannelsByTeam([channel({})], TEAMS, { uid: "me", role: "MEMBER", departmentId: null })
    ).toEqual([]);
  });
});
