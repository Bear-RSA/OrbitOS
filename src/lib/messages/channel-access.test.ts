import { describe, expect, it } from "vitest";
import {
  canCreateChannel,
  canEditMessage,
  canManageChannel,
  canPostToConversation,
  canReadConversation,
  conversationFacts,
  type ChannelManageFacts,
  type ConversationFacts,
} from "@/lib/messages/access";
import { generalChannelId } from "@/lib/messages/conversation-id";

/* ------------------------------------------------------------------ */
/*  Channel access                                                     */
/*                                                                     */
/*  A channel's membership is the department, read off the reader's    */
/*  live user doc, so what is tested is that boundary: the team gets   */
/*  in, the rest of the workspace does not, and the people above every */
/*  team see every team.                                               */
/* ------------------------------------------------------------------ */

const ORG = "org1";
const DESIGN = "deptDesign";
const SALES = "deptSales";

const channel = (over: Partial<ConversationFacts> = {}): ConversationFacts => ({
  type: "channel",
  conversationOrgId: ORG,
  participantIds: [],
  viewerUid: "uidSarah",
  viewerOrgId: ORG,
  viewerRole: "MEMBER",
  conversationDepartmentId: DESIGN,
  viewerDepartmentId: DESIGN,
  archived: false,
  ...over,
});

describe("reading a channel", () => {
  it("lets someone filed in the team read it", () => {
    expect(canReadConversation(channel()).allowed).toBe(true);
  });

  it("keeps another team out", () => {
    expect(canReadConversation(channel({ viewerDepartmentId: SALES }))).toMatchObject({
      allowed: false,
      reason: "not-in-team",
    });
  });

  it("keeps someone in no team out", () => {
    expect(canReadConversation(channel({ viewerDepartmentId: null }))).toMatchObject({
      allowed: false,
      reason: "not-in-team",
    });
  });

  it("refuses when the caller forgot to gather the team at all", () => {
    const { viewerDepartmentId: _, conversationDepartmentId: __, ...bare } = channel();
    expect(canReadConversation(bare).allowed).toBe(false);
  });

  it("lets Owners and Executives read every team's channels", () => {
    for (const role of ["OWNER", "owner", "EXECUTIVE"]) {
      expect(
        canReadConversation(channel({ viewerRole: role, viewerDepartmentId: null })).allowed
      ).toBe(true);
    }
  });

  it("does not let a Manager outside the team in", () => {
    expect(
      canReadConversation(channel({ viewerRole: "MANAGER", viewerDepartmentId: SALES })).allowed
    ).toBe(false);
  });

  it("refuses another workspace even for an owner", () => {
    expect(
      canReadConversation(channel({ viewerRole: "OWNER", viewerOrgId: "org2" }))
    ).toMatchObject({ allowed: false, reason: "wrong-org" });
  });
});

describe("posting in a channel", () => {
  it("lets anyone in the team post", () => {
    expect(canPostToConversation(channel()).allowed).toBe(true);
  });

  it("closes an archived channel to everyone, owners included", () => {
    expect(canPostToConversation(channel({ archived: true }))).toMatchObject({
      allowed: false,
      reason: "archived",
    });
    expect(
      canPostToConversation(channel({ archived: true, viewerRole: "OWNER" })).allowed
    ).toBe(false);
  });

  it("still lets an archived channel be read", () => {
    expect(canReadConversation(channel({ archived: true })).allowed).toBe(true);
  });

  it("does not let someone edit their words in an archived channel", () => {
    expect(
      canEditMessage({
        ...channel({ archived: true }),
        senderId: "uidSarah",
        hasTaskRef: false,
        hasText: true,
      }).allowed
    ).toBe(false);
  });
});

describe("opening a channel", () => {
  const base = {
    viewerOrgId: ORG,
    viewerRole: "MEMBER",
    viewerDepartmentId: DESIGN,
    departmentId: DESIGN,
    departmentOrgId: ORG,
  };

  it("lets anyone in the team open one", () => {
    expect(canCreateChannel(base).allowed).toBe(true);
  });

  it("refuses another team's", () => {
    expect(canCreateChannel({ ...base, departmentId: SALES })).toMatchObject({
      allowed: false,
      reason: "not-in-team",
    });
  });

  it("lets an owner open one in any team", () => {
    expect(
      canCreateChannel({ ...base, viewerRole: "OWNER", viewerDepartmentId: null, departmentId: SALES })
        .allowed
    ).toBe(true);
  });

  it("refuses a team in another workspace", () => {
    expect(
      canCreateChannel({ ...base, viewerRole: "OWNER", departmentOrgId: "org2" })
    ).toMatchObject({ allowed: false, reason: "wrong-org" });
  });
});

describe("changing a channel", () => {
  const manage = (over: Partial<ChannelManageFacts> = {}): ChannelManageFacts => ({
    ...channel(),
    createdBy: "uidMarcus",
    departmentLeadId: "uidLead",
    isDefaultChannel: false,
    ...over,
  });

  it("lets whoever opened it change it", () => {
    expect(canManageChannel(manage({ createdBy: "uidSarah" })).allowed).toBe(true);
  });

  it("lets the team lead change it", () => {
    expect(canManageChannel(manage({ viewerUid: "uidLead" })).allowed).toBe(true);
  });

  it("lets an owner change it", () => {
    expect(canManageChannel(manage({ viewerRole: "OWNER" })).allowed).toBe(true);
  });

  it("refuses anyone else in the team", () => {
    expect(canManageChannel(manage())).toMatchObject({ allowed: false, reason: "not-yours" });
  });

  it("never lets General be changed, even by an owner", () => {
    expect(
      canManageChannel(manage({ viewerRole: "OWNER", isDefaultChannel: true }))
    ).toMatchObject({ allowed: false, reason: "general-channel" });
  });

  it("refuses a group dressed up as a channel", () => {
    expect(
      canManageChannel(manage({ type: "group", participantIds: ["uidSarah"], createdBy: "uidSarah" }))
    ).toMatchObject({ allowed: false, reason: "not-a-channel" });
  });
});

describe("gathering the facts", () => {
  it("carries the team on both sides and reads any timestamp as archived", () => {
    const facts = conversationFacts(
      { type: "channel", orgId: ORG, departmentId: DESIGN, archivedAt: { seconds: 1 } },
      { uid: "u", orgId: ORG, role: "MEMBER", departmentId: DESIGN }
    );
    expect(facts).toMatchObject({
      conversationDepartmentId: DESIGN,
      viewerDepartmentId: DESIGN,
      archived: true,
      participantIds: [],
    });
  });

  it("reads a missing archive mark as live", () => {
    expect(
      conversationFacts(
        { type: "channel", orgId: ORG, departmentId: DESIGN, archivedAt: null },
        { uid: "u", orgId: ORG, role: "MEMBER" }
      ).archived
    ).toBe(false);
  });
});

describe("General's id", () => {
  it("is the same for everyone who asks", () => {
    expect(generalChannelId(ORG, DESIGN)).toBe(generalChannelId(ORG, DESIGN));
    expect(generalChannelId(ORG, DESIGN)).not.toBe(generalChannelId(ORG, SALES));
  });

  it("refuses to build a path out of a slash", () => {
    expect(() => generalChannelId(ORG, "a/b")).toThrow();
  });
});
