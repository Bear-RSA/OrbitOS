"use server";

import { Timestamp as AdminTimestamp } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { requirePage } from "@/lib/auth/caller";
import {
  canCreateChannel,
  canManageChannel,
  conversationFacts,
  isOverseerRole,
  type ConversationDocFacts,
} from "@/lib/messages/access";
import { generalChannelId } from "@/lib/messages/conversation-id";
import {
  MAX_CHANNELS_PER_TEAM,
  archiveChannelSchema,
  channelNameKey,
  createChannelSchema,
  updateChannelSchema,
} from "@/lib/validations/messages";
import { GENERAL_CHANNEL_NAME } from "@/types/message";

/* ------------------------------------------------------------------ */
/*  Channel Server Actions                                             */
/*                                                                     */
/*  A team in OrbitOS is a department, and a channel is a topic inside */
/*  one. Created here and nowhere else, for the reason every           */
/*  conversation is: `firestore.rules` refuses a client create, because */
/*  the document decides who may read it.                              */
/*                                                                     */
/*  A channel carries no participant list. Who may read it is the      */
/*  department on the document against the department on the reader's */
/*  live user doc — the same derived membership Town Hall uses, and    */
/*  for the same reason: there is no Cloud Function here to hook a     */
/*  department change, so a stored list would drift the first time     */
/*  somebody moved teams.                                              */
/* ------------------------------------------------------------------ */

const CONVERSATIONS = "conversations";
const DEPARTMENTS = "departments";

type Result = { success: true } | { success: false; error: string };
export type ChannelResult =
  | { success: true; conversationId: string }
  | { success: false; error: string };

/** A fresh channel document. Null "last" trio for the reason `getOrCreateDmAction` gives. */
function channelDoc(fields: {
  orgId: string;
  departmentId: string;
  name: string;
  description: string;
  isDefaultChannel: boolean;
  createdBy: string;
}) {
  return {
    orgId: fields.orgId,
    type: "channel",
    name: fields.name,
    description: fields.description || null,
    departmentId: fields.departmentId,
    isDefaultChannel: fields.isDefaultChannel,
    archivedAt: null,
    /* Empty on purpose — see the header. Also what keeps a channel out
       of the dm/group rail query, which matches on this array. */
    participantIds: [],
    participantNames: {},
    createdBy: fields.createdBy,
    createdAt: AdminTimestamp.now(),
    lastMessageAt: null,
    lastMessagePreview: null,
    lastMessageBy: null,
    lastReadAt: {},
  };
}

/** The live channels in one team, for the name check and the cap. */
async function liveChannels(orgId: string, departmentId: string) {
  const snap = await adminDb
    .collection(CONVERSATIONS)
    .where("orgId", "==", orgId)
    .where("type", "==", "channel")
    .where("departmentId", "==", departmentId)
    .get();
  return snap.docs.filter((d) => !d.data().archivedAt);
}

/* ------------------------------------------------------------------ */
/*  General                                                            */
/* ------------------------------------------------------------------ */

/**
 * Every team the caller can see gets its General channel, materialized
 * on first touch — the same lazy bargain Town Hall makes, for the same
 * reason: no hook on department creation, and a back-fill would be a
 * migration to maintain forever.
 *
 * Someone filed in a team brings their own team's General into being.
 * An Owner or Executive brings every team's, since they see them all.
 */
export async function ensureTeamChannelsAction(): Promise<Result> {
  try {
    const caller = await requirePage("messages");
    if (!caller.ok) return { success: false, error: caller.error };

    let departmentIds: string[];
    if (isOverseerRole(caller.role)) {
      const snap = await adminDb
        .collection(DEPARTMENTS)
        .where("orgId", "==", caller.orgId)
        .get();
      departmentIds = snap.docs.map((d) => d.id);
    } else if (caller.departmentId) {
      const dept = await adminDb.collection(DEPARTMENTS).doc(caller.departmentId).get();
      departmentIds = dept.exists && dept.data()?.orgId === caller.orgId ? [dept.id] : [];
    } else {
      departmentIds = [];
    }
    if (departmentIds.length === 0) return { success: true };

    const refs = departmentIds.map((id) =>
      adminDb.collection(CONVERSATIONS).doc(generalChannelId(caller.orgId, id))
    );
    const snaps = await adminDb.getAll(...refs);

    await Promise.all(
      snaps
        .map((snap, i) => ({ snap, departmentId: departmentIds[i] }))
        .filter(({ snap }) => !snap.exists)
        .map(async ({ snap, departmentId }) => {
          try {
            await snap.ref.create(
              channelDoc({
                orgId: caller.orgId,
                departmentId,
                name: GENERAL_CHANNEL_NAME,
                description: "",
                isDefaultChannel: true,
                createdBy: caller.uid,
              })
            );
          } catch (err) {
            /* Two people opening Messages at once — the id is derived,
               so the loser is already looking at the winner's document. */
            const code = (err as { code?: unknown } | null)?.code;
            if (code !== 6 && code !== "already-exists") throw err;
          }
        })
    );

    return { success: true };
  } catch (err) {
    console.error("[ChannelAction] Failed to open team channels:", err);
    return { success: false, error: "Could not open your team's channels." };
  }
}

/* ------------------------------------------------------------------ */
/*  Creating                                                           */
/* ------------------------------------------------------------------ */

/**
 * Opens a new channel in a team.
 *
 * The department is read here rather than trusted: the id the browser
 * sent is a request, and the orgId on the department is the fact that
 * decides whether it is the caller's to add to.
 */
export async function createChannelAction(input: unknown): Promise<ChannelResult> {
  try {
    const parsed = createChannelSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid channel." };
    }
    const { departmentId, name, description } = parsed.data;

    const caller = await requirePage("messages");
    if (!caller.ok) return { success: false, error: caller.error };

    const dept = await adminDb.collection(DEPARTMENTS).doc(departmentId).get();
    if (!dept.exists) return { success: false, error: "That team no longer exists." };

    const decision = canCreateChannel({
      viewerOrgId: caller.orgId,
      viewerRole: caller.role,
      viewerDepartmentId: caller.departmentId,
      departmentId,
      departmentOrgId: (dept.data()?.orgId as string) ?? "",
    });
    if (!decision.allowed) return { success: false, error: decision.message };

    const existing = await liveChannels(caller.orgId, departmentId);
    if (existing.length >= MAX_CHANNELS_PER_TEAM) {
      return {
        success: false,
        error: `A team can hold ${MAX_CHANNELS_PER_TEAM} channels. Archive one to make room.`,
      };
    }
    const key = channelNameKey(name);
    if (
      key === channelNameKey(GENERAL_CHANNEL_NAME) ||
      existing.some((d) => channelNameKey((d.data().name as string) ?? "") === key)
    ) {
      return { success: false, error: "This team already has a channel with that name." };
    }

    const ref = adminDb.collection(CONVERSATIONS).doc();
    await ref.set(
      channelDoc({
        orgId: caller.orgId,
        departmentId,
        name,
        description,
        isDefaultChannel: false,
        createdBy: caller.uid,
      })
    );

    return { success: true, conversationId: ref.id };
  } catch (err) {
    console.error("[ChannelAction] Failed to create channel:", err);
    return { success: false, error: "Could not create that channel." };
  }
}

/* ------------------------------------------------------------------ */
/*  Changing                                                           */
/* ------------------------------------------------------------------ */

/** Reads a channel and decides whether the caller may change it. */
async function manageable(conversationId: string) {
  const caller = await requirePage("messages");
  if (!caller.ok) return { ok: false as const, error: caller.error };

  const ref = adminDb.collection(CONVERSATIONS).doc(conversationId);
  const snap = await ref.get();
  if (!snap.exists) return { ok: false as const, error: "That channel no longer exists." };
  const channel = snap.data()!;

  const departmentId = (channel.departmentId as string | null) ?? null;
  const dept = departmentId
    ? await adminDb.collection(DEPARTMENTS).doc(departmentId).get()
    : null;

  const decision = canManageChannel({
    ...conversationFacts(channel as ConversationDocFacts, caller),
    createdBy: (channel.createdBy as string) ?? "",
    departmentLeadId: (dept?.data()?.leadId as string | null) ?? null,
    isDefaultChannel: channel.isDefaultChannel === true,
  });
  if (!decision.allowed) return { ok: false as const, error: decision.message };

  return { ok: true as const, ref, channel, caller };
}

/** Renames a channel and sets its one-line description. */
export async function updateChannelAction(input: unknown): Promise<Result> {
  try {
    const parsed = updateChannelSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid channel." };
    }
    const { conversationId, name, description } = parsed.data;

    const found = await manageable(conversationId);
    if (!found.ok) return { success: false, error: found.error };

    const key = channelNameKey(name);
    const siblings = await liveChannels(
      found.caller.orgId,
      (found.channel.departmentId as string) ?? ""
    );
    if (
      key === channelNameKey(GENERAL_CHANNEL_NAME) ||
      siblings.some(
        (d) => d.id !== conversationId && channelNameKey((d.data().name as string) ?? "") === key
      )
    ) {
      return { success: false, error: "This team already has a channel with that name." };
    }

    await found.ref.update({ name, description: description || null });
    return { success: true };
  } catch (err) {
    console.error("[ChannelAction] Failed to update channel:", err);
    return { success: false, error: "Could not save that channel." };
  }
}

/**
 * Archives a channel, or brings one back.
 *
 * Archiving hides it from the team's list and closes it to new posts.
 * Nothing is deleted — a channel is the account of what a team said,
 * and the same reasoning that keeps a withdrawn message's record keeps
 * this one's.
 */
export async function setChannelArchivedAction(input: unknown): Promise<Result> {
  try {
    const parsed = archiveChannelSchema.safeParse(input);
    if (!parsed.success) return { success: false, error: "Invalid channel." };
    const { conversationId, archived } = parsed.data;

    const found = await manageable(conversationId);
    if (!found.ok) return { success: false, error: found.error };

    if (!archived) {
      const siblings = await liveChannels(
        found.caller.orgId,
        (found.channel.departmentId as string) ?? ""
      );
      if (siblings.length >= MAX_CHANNELS_PER_TEAM) {
        return {
          success: false,
          error: `A team can hold ${MAX_CHANNELS_PER_TEAM} channels. Archive one to make room.`,
        };
      }
      const key = channelNameKey((found.channel.name as string) ?? "");
      if (siblings.some((d) => channelNameKey((d.data().name as string) ?? "") === key)) {
        return {
          success: false,
          error: "Another channel in this team has taken that name. Rename one first.",
        };
      }
    }

    await found.ref.update({ archivedAt: archived ? AdminTimestamp.now() : null });
    return { success: true };
  } catch (err) {
    console.error("[ChannelAction] Failed to archive channel:", err);
    return { success: false, error: "Could not change that channel." };
  }
}
