"use server";

import { FieldValue, Timestamp as AdminTimestamp } from "firebase-admin/firestore";
import { z } from "zod";
import { adminDb } from "@/lib/firebase/admin";
import { requireCaller } from "@/lib/auth/caller";
import { callParticipantNames, callParticipants, isOnCall, type PartyShapedCall } from "@/lib/calls/party";
import { callChatName } from "@/lib/calls/call-chat";
import { dmConversationId } from "@/lib/messages/conversation-id";
import { verifyChatTicket } from "@/lib/calls/chat-ticket";
import { messagePreview } from "@/lib/validations/messages";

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
/*    scheduled   → the meeting's own thread, kept on the event as     */
/*                  `chatConversationId`. Members read it as members;  */
/*                  guests have no account and come through the        */
/*                  ticket actions at the bottom of this file.         */
/*                                                                     */
/*  Conversations are created on the server only — see the note atop  */
/*  `actions/messages` — which is why this is an action and not a      */
/*  client query.                                                      */
/* ------------------------------------------------------------------ */

const inputSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("direct"), callId: z.string().trim().min(1).max(128) }),
  z.object({ kind: z.literal("group"), conversationId: z.string().trim().min(1).max(1_500) }),
  z.object({ kind: z.literal("scheduled"), roomId: z.string().trim().min(1).max(128) }),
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

    if (parsed.data.kind === "scheduled") {
      const event = await findEventByRoom(parsed.data.roomId);
      const attendees = (event?.data.attendees as string[] | undefined) ?? [];
      if (
        !event ||
        event.data.orgId !== caller.orgId ||
        (event.data.createdBy !== caller.uid && !attendees.includes(caller.uid))
      ) {
        return { success: false, error: "That meeting is not yours to chat in." };
      }
      const conversationId = await ensureMeetingThread(event.ref, { uid: caller.uid, name: caller.name });
      return { success: true, conversationId };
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

/* ------------------------------------------------------------------ */
/*  Scheduled meetings                                                 */
/* ------------------------------------------------------------------ */

const MAX_GUEST_LINE = 2_000;
const GUEST_HISTORY = 100;

async function findEventByRoom(roomId: string) {
  const snap = await adminDb.collection("events").where("roomId", "==", roomId).limit(1).get();
  if (snap.empty) return null;
  const doc = snap.docs[0];
  return { ref: doc.ref, data: doc.data() };
}

function meetingThreadName(title: unknown): string {
  const name = `Meeting · ${typeof title === "string" && title.trim() ? title.trim() : "Call"}`;
  return name.length > 60 ? `${name.slice(0, 59)}…` : name;
}

/**
 * The meeting's thread, made on first use. Whoever is on the invitation
 * is in it from the start, so the chat is waiting in their Messages
 * after the meeting whether or not they joined; a member passed in as
 * `joiner` is added too (somebody rung in later, say).
 */
async function ensureMeetingThread(
  eventRef: FirebaseFirestore.DocumentReference,
  joiner: { uid: string; name: string } | null
): Promise<string> {
  return adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(eventRef);
    const event = snap.data();
    if (!event) throw new Error("That meeting is gone.");

    const existing = event.chatConversationId as string | undefined;
    if (existing) {
      if (joiner) {
        tx.update(adminDb.collection(CONVERSATIONS).doc(existing), {
          participantIds: FieldValue.arrayUnion(joiner.uid),
          [`participantNames.${joiner.uid}`]: joiner.name,
        });
      }
      return existing;
    }

    const members = new Set<string>([event.createdBy as string, ...((event.attendees as string[]) ?? [])]);
    if (joiner) members.add(joiner.uid);
    const ids = [...members].filter(Boolean);
    const users = await tx.getAll(...ids.map((id) => adminDb.collection("users").doc(id)));
    const names: Record<string, string> = {};
    ids.forEach((id, i) => {
      names[id] = (users[i].data()?.name as string) || (joiner?.uid === id ? joiner.name : "Operative");
    });

    const ref = adminDb.collection(CONVERSATIONS).doc();
    tx.set(ref, {
      ...emptyThread(event.orgId as string, event.createdBy as string),
      type: "group",
      name: meetingThreadName(event.title),
      participantIds: ids.sort(),
      participantNames: names,
    });
    tx.update(eventRef, { chatConversationId: ref.id });
    return ref.id;
  });
}

export interface GuestChatLine {
  id: string;
  senderId: string;
  text: string;
  /** Unix millis; null while the server clock has not stamped it. */
  at: number | null;
}

export type GuestChatResult =
  | { success: true; lines: GuestChatLine[]; names: Record<string, string>; selfId: string }
  | { success: false; error: string };

const ticketSchema = z.object({ ticket: z.string().min(1).max(2_000) });
/* `since`: the newest line the guest already holds, so a poll reads only
   what is new — a poll every few seconds re-reading a hundred lines is
   a hundred billed reads each time. */
const guestReadSchema = ticketSchema.extend({ since: z.number().int().nonnegative().nullable().optional() });
const guestSendSchema = ticketSchema.extend({ text: z.string().trim().min(1).max(MAX_GUEST_LINE) });

async function guestThread(rawTicket: string) {
  const ticket = verifyChatTicket(rawTicket);
  if (!ticket) return { error: "Your seat in this meeting has run out. Rejoin to keep chatting." } as const;
  const event = await findEventByRoom(ticket.roomId);
  if (!event) return { error: "That meeting is gone." } as const;
  const conversationId =
    (event.data.chatConversationId as string | undefined) ?? (await ensureMeetingThread(event.ref, null));
  return { ticket, conversationId } as const;
}

/**
 * The meeting's chat, for a guest — polled, since a guest cannot
 * subscribe. With `since`, only the lines after it.
 */
export async function readGuestCallChatAction(input: unknown): Promise<GuestChatResult> {
  try {
    const parsed = guestReadSchema.safeParse(input);
    if (!parsed.success) return { success: false, error: "Invalid chat." };
    const found = await guestThread(parsed.data.ticket);
    if ("error" in found) return { success: false, error: found.error as string };

    const ref = adminDb.collection(CONVERSATIONS).doc(found.conversationId);
    const [conversation, recent] = await Promise.all([
      ref.get(),
      (parsed.data.since
        ? ref
            .collection("messages")
            .where("createdAt", ">", AdminTimestamp.fromMillis(parsed.data.since))
            .orderBy("createdAt", "desc")
        : ref.collection("messages").orderBy("createdAt", "desc")
      )
        .limit(GUEST_HISTORY)
        .get(),
    ]);

    /* Only lines from this meeting's room onward would be tidier, but
       the thread is the meeting's own: everything in it belongs here. */
    const lines = recent.docs
      .map((doc): GuestChatLine => {
        const m = doc.data();
        const at = m.createdAt as FirebaseFirestore.Timestamp | null;
        return {
          id: doc.id,
          senderId: m.senderId as string,
          text: m.deletedAt ? "Message withdrawn" : (m.text as string) || (m.attachment ? "Sent a picture" : ""),
          at: at ? at.toMillis() : null,
        };
      })
      .reverse();

    return {
      success: true,
      lines,
      names: (conversation.data()?.participantNames ?? {}) as Record<string, string>,
      selfId: found.ticket.identity,
    };
  } catch (err) {
    console.error("[CallChat] Guest read failed:", err);
    return { success: false, error: "Could not load the chat." };
  }
}

/** A guest's line, written as the name on their ticket. */
export async function sendGuestCallChatAction(input: unknown): Promise<{ success: true } | { success: false; error: string }> {
  try {
    const parsed = guestSendSchema.safeParse(input);
    if (!parsed.success) return { success: false, error: "Write something first (2,000 characters at most)." };
    const found = await guestThread(parsed.data.ticket);
    if ("error" in found) return { success: false, error: found.error as string };

    const { ticket, conversationId } = found;
    const ref = adminDb.collection(CONVERSATIONS).doc(conversationId);
    const text = parsed.data.text;

    const batch = adminDb.batch();
    batch.set(ref.collection("messages").doc(), {
      senderId: ticket.identity,
      text,
      attachment: null,
      createdAt: FieldValue.serverTimestamp(),
      asCompany: false,
      editedAt: null,
      deletedAt: null,
    });
    /* Named on the thread so members see who said it, but never added to
       `participantIds`: a guest is a voice in the thread, not a reader
       of the rest of the workspace's Messages. */
    batch.update(ref, {
      [`participantNames.${ticket.identity}`]: ticket.name,
      lastMessageAt: FieldValue.serverTimestamp(),
      lastMessagePreview: messagePreview(text),
      lastMessageBy: ticket.identity,
      lastMessageAsCompany: false,
    });
    await batch.commit();
    return { success: true };
  } catch (err) {
    console.error("[CallChat] Guest send failed:", err);
    return { success: false, error: "That did not send. Try again." };
  }
}
