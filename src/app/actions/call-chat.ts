"use server";

import { FieldValue, Timestamp as AdminTimestamp } from "firebase-admin/firestore";
import { z } from "zod";
import { adminDb } from "@/lib/firebase/admin";
import { requireCaller } from "@/lib/auth/caller";
import { callParticipantNames, callParticipants, isOnCall, type PartyShapedCall } from "@/lib/calls/party";
import { callChatName } from "@/lib/calls/call-chat";
import { dmConversationId } from "@/lib/messages/conversation-id";

/* ------------------------------------------------------------------ */
/*  Call chat                                                          */
/*                                                                     */
/*  Which Messages thread a call's chat is written to. Teams keeps a   */
/*  meeting's chat after the meeting ends; this is how OrbitOS does.   */
/*                                                                     */
/*    group call  → the group thread the call was started from. The   */
/*                  call already lives on that conversation.           */
/*    direct call → the DM between the two people, while it is two.   */
/*                  Once somebody is rung in, a group thread for the   */
/*                  call, kept on the call as `chatConversationId`,    */
/*                  and widened as more people join.                   */
/*                                                                     */
/*  Conversations are created on the server only — see the note atop  */
/*  `actions/messages` — which is why this is an action and not a      */
/*  client query.                                                      */
/* ------------------------------------------------------------------ */

const inputSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("direct"), callId: z.string().trim().min(1).max(128) }),
  z.object({ kind: z.literal("group"), conversationId: z.string().trim().min(1).max(1_500) }),
]);

export type CallChatResult = { success: true; conversationId: string } | { success: false; error: string };

const CONVERSATIONS = "conversations";

function emptyThread(orgId: string, createdBy: string) {
  return {
    orgId,
    createdBy,
    createdAt: AdminTimestamp.now(),
    lastMessageAt: null,
    lastMessagePreview: null,
    lastMessageBy: null,
    lastReadAt: {},
  };
}

export async function getCallChatAction(input: unknown): Promise<CallChatResult> {
  try {
    const parsed = inputSchema.safeParse(input);
    if (!parsed.success) return { success: false, error: "Invalid call." };

    const caller = await requireCaller();
    if (!caller.ok) return { success: false, error: caller.error };

    if (parsed.data.kind === "group") {
      const snap = await adminDb.collection(CONVERSATIONS).doc(parsed.data.conversationId).get();
      const data = snap.data();
      if (!data || data.orgId !== caller.orgId || !(data.participantIds as string[] | undefined)?.includes(caller.uid)) {
        return { success: false, error: "That conversation is gone." };
      }
      return { success: true, conversationId: snap.id };
    }

    const callRef = adminDb.collection("calls").doc(parsed.data.callId);

    return await adminDb.runTransaction(async (tx): Promise<CallChatResult> => {
      const callSnap = await tx.get(callRef);
      const call = callSnap.data();
      if (!call || call.orgId !== caller.orgId || !isOnCall(call as PartyShapedCall, caller.uid)) {
        return { success: false, error: "That call has ended." };
      }

      const party = callParticipants(call as PartyShapedCall);
      const names = callParticipantNames(call as PartyShapedCall);
      const nameMap: Record<string, string> = {};
      for (const id of party) nameMap[id] = names[id] || "Operative";

      /* Two people: their DM. A call is one more thing they said to each
         other, and it belongs with everything else they did. */
      if (party.length <= 2) {
        const other = party.find((id) => id !== caller.uid);
        if (!other) return { success: false, error: "That call has ended." };

        const id = dmConversationId(caller.orgId, caller.uid, other);
        const ref = adminDb.collection(CONVERSATIONS).doc(id);
        const existing = await tx.get(ref);
        if (!existing.exists) {
          tx.create(ref, {
            ...emptyThread(caller.orgId, caller.uid),
            type: "dm",
            name: null,
            participantIds: [caller.uid, other].sort(),
            participantNames: { [caller.uid]: nameMap[caller.uid], [other]: nameMap[other] },
          });
        }
        return { success: true, conversationId: id };
      }

      /* Three or more: the call's own thread, widened to whoever is in it. */
      const threadId = call.chatConversationId as string | undefined;
      if (threadId) {
        const ref = adminDb.collection(CONVERSATIONS).doc(threadId);
        tx.update(ref, {
          participantIds: FieldValue.arrayUnion(...party),
          ...Object.fromEntries(party.map((id) => [`participantNames.${id}`, nameMap[id]])),
        });
        return { success: true, conversationId: threadId };
      }

      const ref = adminDb.collection(CONVERSATIONS).doc();
      tx.set(ref, {
        ...emptyThread(caller.orgId, caller.uid),
        type: "group",
        name: callChatName(Object.values(nameMap)),
        participantIds: [...party].sort(),
        participantNames: nameMap,
      });
      tx.update(callRef, { chatConversationId: ref.id });
      return { success: true, conversationId: ref.id };
    });
  } catch (err) {
    console.error("[CallChat] Failed to resolve a call's chat:", err);
    return { success: false, error: "Could not open the call's chat." };
  }
}
