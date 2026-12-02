import {
  Timestamp as FirestoreTimestamp,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit as limitTo,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type DocumentSnapshot,
  type Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import type { Conversation, Message, MessageAttachment } from "@/types/message";
import { messagePreview, messageTextSchema } from "@/lib/validations/messages";
import { attachmentPreview, hasContent, isValidAttachment } from "@/lib/messages/attachment";
import { MAX_MENTIONS } from "@/lib/messages/mentions";
import type { Reaction } from "@/lib/messages/reactions";

/* ------------------------------------------------------------------ */
/*  Message subscriptions and writes                                   */
/*                                                                     */
/*  Narrow client listeners, the same pattern as `queries/members` and */
/*  `queries/calls` — one open conversation, one bounded query. NOT    */
/*  the SSE path in `/api/telemetry/stream`: that exists because an    */
/*  org-wide activity aggregate got expensive enough to need a         */
/*  concurrency guard, and a conversation is the opposite shape. One   */
/*  thread, one listener, an explicit `limit` on every one of them.    */
/*                                                                     */
/*  The bound is not decoration. Chat volume over a year will dwarf    */
/*  the activity log that guard was built for, and an unbounded        */
/*  listener on a two-year-old thread re-downloads the entire history  */
/*  every time somebody opens it.                                      */
/* ------------------------------------------------------------------ */

const CONVERSATIONS_COLLECTION = "conversations";
const MESSAGES_SUBCOLLECTION = "messages";

/**
 * How many messages a thread holds open at once, and how many one
 * scroll-up fetches. Roughly two screens: enough that opening a thread
 * shows a conversation rather than a fragment.
 */
export const MESSAGE_PAGE_SIZE = 50;

/**
 * How many threads the left rail holds open.
 *
 * Bounded for the same reason the transcript is: somebody two years
 * into the product has hundreds of dead one-line threads, and the rail
 * only ever shows the top of the list.
 */
export const CONVERSATION_PAGE_SIZE = 50;

function messagesRef(conversationId: string) {
  return collection(db, CONVERSATIONS_COLLECTION, conversationId, MESSAGES_SUBCOLLECTION);
}

/**
 * A message as the thread draws it.
 *
 * `estimate` rather than the default null for a server timestamp that
 * has not come back yet: a line you just sent is on this device before
 * the server has stamped it, and with a null `createdAt` it would sort
 * wrongly and fall foul of the cleared-before filter — the sender would
 * see nothing at all until the write was acknowledged. `pending` is the
 * same fact said plainly, for the "Sending…" receipt.
 */
function toMessage(d: DocumentSnapshot): Message {
  return {
    id: d.id,
    ...d.data({ serverTimestamps: "estimate" }),
    pending: d.metadata.hasPendingWrites,
  } as Message;
}

/* ------------------------------------------------------------------ */
/*  Reading                                                            */
/* ------------------------------------------------------------------ */

/**
 * The threads this person is in, most recently active first.
 *
 * Covers dms and groups. Town Hall is deliberately NOT here: it has no
 * `participantIds`, because its membership is the org itself, so it is
 * watched by id through `subscribeToConversation` and pinned to the top
 * of the rail instead.
 *
 * `orgId` is pinned alongside the array filter, and that is not
 * decorative. The read rule requires `isInOrg(resource.data.orgId)`,
 * and Firestore only permits a listen when the rule is provable from
 * the query's own constraints — without it the whole subscription is
 * denied and the rail comes back empty, exactly as `queries/calls`
 * pins it for the same reason.
 *
 * A thread nobody has written in yet sorts last, since `lastMessageAt`
 * is null until the first send. It is still in the list, which is what
 * matters: opening a dm and finding it missing from the rail would be
 * worse than finding it at the bottom.
 */
export function subscribeToConversations(
  uid: string,
  orgId: string,
  callback: (conversations: Conversation[]) => void,
  pageSize: number = CONVERSATION_PAGE_SIZE
) {
  const q = query(
    collection(db, CONVERSATIONS_COLLECTION),
    where("orgId", "==", orgId),
    where("participantIds", "array-contains", uid),
    orderBy("lastMessageAt", "desc"),
    limitTo(pageSize)
  );

  return onSnapshot(
    q,
    (snapshot) =>
      callback(snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as Conversation)),
    (err) => {
      console.error("[Conversations Subscription Error]:", err);
      callback([]);
    }
  );
}

/**
 * How many channels the Teams tab holds open. A team holds at most
 * `MAX_CHANNELS_PER_TEAM` live ones; this bounds an Owner watching every
 * team at once, archived channels included.
 */
export const CHANNEL_PAGE_SIZE = 300;

/**
 * The team channels this person can see, live.
 *
 * A separate query from the rail's, because a channel has no
 * `participantIds` to match on — its membership is the department. The
 * shape of the query is what the read rule is proven against, so it
 * has to say what the rule says:
 *
 * - Someone filed in a team asks for `departmentId == theirs`, which is
 *   the operand `inChannelTeam` checks.
 * - An Owner or Executive asks for every channel in the org, which
 *   `isOverseer` proves without looking at the department at all.
 *
 * Equality filters only, and the order is decided on the client, so no
 * composite index is needed.
 */
export function subscribeToChannels(
  orgId: string,
  scope: { all: true } | { departmentId: string },
  callback: (channels: Conversation[]) => void
) {
  const filters = [
    where("orgId", "==", orgId),
    where("type", "==", "channel"),
    ...("departmentId" in scope ? [where("departmentId", "==", scope.departmentId)] : []),
  ];
  const q = query(collection(db, CONVERSATIONS_COLLECTION), ...filters, limitTo(CHANNEL_PAGE_SIZE));

  return onSnapshot(
    q,
    (snapshot) =>
      callback(snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as Conversation)),
    (err) => {
      console.error("[Channels Subscription Error]:", err);
      callback([]);
    }
  );
}

/**
 * The direct thread between the viewer and one other person, if there
 * is one.
 *
 * The same query the left rail runs, read once, rather than a get of
 * the dm's derived id: a thread that doesn't exist yet can't be read by
 * id at all (the rule dereferences its orgId, so the get is denied), and
 * that would put a permission error in the console for every colleague
 * the viewer has never messaged. A query over threads the viewer is in
 * simply comes back without it.
 */
export async function findDirectThread(
  viewerUid: string,
  orgId: string,
  otherUid: string
): Promise<Conversation | null> {
  const q = query(
    collection(db, CONVERSATIONS_COLLECTION),
    where("orgId", "==", orgId),
    where("participantIds", "array-contains", viewerUid),
    orderBy("lastMessageAt", "desc"),
    limitTo(CONVERSATION_PAGE_SIZE)
  );
  const snapshot = await getDocs(q);
  const match = snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }) as Conversation)
    .find((c) => c.type === "dm" && c.participantIds?.includes(otherUid));
  return match ?? null;
}

/**
 * One conversation, live.
 *
 * A direct document listener rather than a query, which is what lets
 * Town Hall sit in the left rail without being in anybody's
 * `participantIds`: its id is derivable, so the client can watch it by
 * name. It fires with `null` until the document is materialized.
 */
export function subscribeToConversation(
  conversationId: string,
  callback: (conversation: Conversation | null) => void
) {
  return onSnapshot(
    doc(db, CONVERSATIONS_COLLECTION, conversationId),
    (snap) =>
      callback(snap.exists() ? ({ id: snap.id, ...snap.data() } as Conversation) : null),
    (err) => {
      console.error("[Conversation Subscription Error]:", err);
      callback(null);
    }
  );
}

/**
 * One message, live — for Town Hall's pinned notices, which may sit far
 * above the page the transcript has loaded. Null once it is deleted.
 */
export function subscribeToMessage(
  conversationId: string,
  messageId: string,
  callback: (message: Message | null) => void
) {
  return onSnapshot(
    doc(messagesRef(conversationId), messageId),
    (snap) => callback(snap.exists() ? toMessage(snap) : null),
    (err) => {
      console.error("[Message Subscription Error]:", err);
      callback(null);
    }
  );
}

/**
 * The newest messages in a thread, live, oldest-first.
 *
 * Firestore can only take the newest N by ordering DESCENDING, but a
 * transcript reads downward — so the page is fetched newest-first and
 * handed back reversed. The caller gets a thread in reading order and
 * never has to know which way the query ran.
 */
export function subscribeToMessages(
  conversationId: string,
  callback: (messages: Message[]) => void,
  pageSize: number = MESSAGE_PAGE_SIZE
) {
  const q = query(
    messagesRef(conversationId),
    orderBy("createdAt", "desc"),
    limitTo(pageSize)
  );

  /* Metadata changes too, so a line flips from Sending to Sent when the
     server acknowledges it — otherwise nothing about the data changes
     and the snapshot never fires. */
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => callback(snapshot.docs.map(toMessage).reverse()),
    (err) => {
      console.error("[Messages Subscription Error]:", err);
      callback([]);
    }
  );
}

/**
 * One page of history older than what is already on screen.
 *
 * A one-shot read, not a listener: history does not change, and keeping
 * a listener open per page would turn scrolling back through a long
 * thread into a growing pile of subscriptions.
 */
export async function loadOlderMessages(
  conversationId: string,
  before: Timestamp,
  pageSize: number = MESSAGE_PAGE_SIZE
): Promise<Message[]> {
  const q = query(
    messagesRef(conversationId),
    orderBy("createdAt", "desc"),
    startAfter(before),
    limitTo(pageSize)
  );

  const snapshot = await getDocs(q);
  return snapshot.docs.map(toMessage).reverse();
}

/* ------------------------------------------------------------------ */
/*  Writing                                                            */
/* ------------------------------------------------------------------ */

/**
 * Sends one message.
 *
 * Two writes in one batch, because they are one fact: the message
 * itself, and the "what happened last" trio the left rail renders from.
 * Split apart, a failure between them leaves a thread whose preview
 * disagrees with its last message — and the rail is the only place most
 * of these threads are ever seen from.
 *
 * `createdAt` is a server timestamp because the rule pins it to
 * `request.time`. A client clock is not evidence of when something was
 * said, and here it would also decide the order of the transcript.
 *
 * No `senderName` is written — see the note in `types/message`. The
 * thread resolves it from the member list it already holds.
 */
export function queueMessage(
  conversationId: string,
  senderId: string,
  rawText: string,
  attachment: MessageAttachment | null = null,
  /** Town Hall only: post under the company's name. The rules hold it there. */
  asCompany = false,
  /** The message in this thread being answered, if any. */
  replyToId: string | null = null,
  /** Who the text names with an @mention, already checked against it. */
  mentions: string[] = []
): { messageId: string; committed: Promise<void> } {
  const text = rawText.trim();

  /* A picture may travel with no words, and words with no picture, but
     an empty row is not a message. */
  if (!hasContent(text, attachment)) {
    throw new Error("Write something first.");
  }
  if (text) messageTextSchema.parse(text);

  /* Refused here so the sender gets a message rather than a rejected
     write. The rules refuse it again — see the note in
     `lib/messages/attachment` about why the URL is not the client's to
     choose freely. */
  if (attachment && !isValidAttachment(attachment)) {
    throw new Error("That attachment is not allowed.");
  }

  const batch = writeBatch(db);
  const messageRef = doc(messagesRef(conversationId));

  batch.set(messageRef, {
    senderId,
    text,
    attachment,
    createdAt: serverTimestamp(),
    asCompany,
    /* Only on a reply. An ordinary line carries no such key, so it still
       passes a ruleset deployed before replies existed. */
    ...(replyToId ? { replyToId } : {}),
    /* Same reasoning: only when somebody is named. */
    ...(mentions.length ? { mentions: mentions.slice(0, MAX_MENTIONS) } : {}),
    editedAt: null,
    deletedAt: null,
  });

  batch.update(doc(db, CONVERSATIONS_COLLECTION, conversationId), {
    lastMessageAt: serverTimestamp(),
    /* The rail cannot show a picture, so it says what arrived. Words win
       when there are any — a caption is more use than "Sent a GIF". */
    lastMessagePreview: text
      ? messagePreview(text)
      : attachmentPreview(attachment?.kind ?? "gif"),
    lastMessageBy: senderId,
    lastMessageAsCompany: asCompany,
  });

  /* Not awaited here. The write is in the local cache the moment it is
     made — the thread shows it — but the promise only settles when the
     server acknowledges it, which on a dropped connection is whenever
     the connection comes back. The composer must not wait on that. */
  return { messageId: messageRef.id, committed: batch.commit() };
}

/**
 * Marks the thread read for one person.
 *
 * A dotted field path, so this touches one key of `lastReadAt` and
 * leaves everybody else's alone — which is exactly what the rule
 * enforces. Writing the whole map back would be rejected.
 */
/**
 * Clears the thread from this person's rail.
 *
 * A dotted field path, so it touches one key of `clearedAt` and leaves
 * everybody else's alone — which is exactly what the rule enforces, and
 * why "clear" here cannot become "delete for both of us".
 *
 * Nothing is removed. The messages stay, the other participant's view
 * is untouched, and the thread returns to the rail as soon as somebody
 * writes in it again.
 */
export async function clearConversation(
  conversationId: string,
  uid: string
): Promise<void> {
  await updateDoc(doc(db, CONVERSATIONS_COLLECTION, conversationId), {
    [`clearedAt.${uid}`]: serverTimestamp(),
  });
}

/**
 * Records that this person's OrbitOS has received the thread's newest
 * message: the "Delivered" receipt. One key of `lastDeliveredAt`, the
 * same dotted write as the read receipt, under the same own-key rule.
 */
export async function markConversationDelivered(
  conversationId: string,
  uid: string
): Promise<void> {
  await updateDoc(doc(db, CONVERSATIONS_COLLECTION, conversationId), {
    [`lastDeliveredAt.${uid}`]: serverTimestamp(),
  });
}

export async function markConversationRead(
  conversationId: string,
  uid: string
): Promise<void> {
  await updateDoc(doc(db, CONVERSATIONS_COLLECTION, conversationId), {
    [`lastReadAt.${uid}`]: serverTimestamp(),
  });
}

/**
 * Adds or takes back one of this person's reactions.
 *
 * A dotted path into `reactions`, so it touches this person's key and
 * nobody else's — exactly what the rule allows. `arrayUnion` and
 * `arrayRemove` rather than writing the list back, so two quick taps on
 * different emoji from two tabs cannot overwrite each other.
 */
export async function setReaction(
  conversationId: string,
  messageId: string,
  uid: string,
  emoji: Reaction,
  on: boolean
): Promise<void> {
  await updateDoc(doc(messagesRef(conversationId), messageId), {
    [`reactions.${uid}`]: on ? arrayUnion(emoji) : arrayRemove(emoji),
  });
}

/* ------------------------------------------------------------------ */
/*  Typing                                                             */
/* ------------------------------------------------------------------ */

const TYPING_SUBCOLLECTION = "typing";

/** Says "I am typing here" — one write, throttled by the caller. */
export async function announceTyping(conversationId: string, uid: string): Promise<void> {
  await setDoc(doc(db, CONVERSATIONS_COLLECTION, conversationId, TYPING_SUBCOLLECTION, uid), {
    at: serverTimestamp(),
  });
}

/** Stops showing as typing: on send, on an emptied box, on leaving. */
export async function stopTyping(conversationId: string, uid: string): Promise<void> {
  await deleteDoc(doc(db, CONVERSATIONS_COLLECTION, conversationId, TYPING_SUBCOLLECTION, uid));
}

/**
 * Who has pulsed in this thread since a moment before it opened, live,
 * as uid → the pulse's server millis.
 *
 * Bounded by time rather than by count: everyone who typed here last
 * month has a document, and none of them is news. Anyone who pulses
 * after `since` is in the results from then on, which is exactly who
 * the thread needs to hear about.
 */
export function subscribeToTyping(
  conversationId: string,
  since: Date,
  callback: (pulses: Record<string, number>) => void
) {
  const q = query(
    collection(db, CONVERSATIONS_COLLECTION, conversationId, TYPING_SUBCOLLECTION),
    where("at", ">", FirestoreTimestamp.fromDate(since))
  );
  return onSnapshot(
    q,
    (snapshot) =>
      callback(
        Object.fromEntries(
          snapshot.docs
            .filter((d) => !d.metadata.hasPendingWrites)
            .map((d) => [
              d.id,
              (d.data({ serverTimestamps: "estimate" }).at as FirestoreTimestamp | null)?.toMillis?.() ?? 0,
            ])
        )
      ),
    (err) => {
      console.error("[Typing Subscription Error]:", err);
      callback({});
    }
  );
}
