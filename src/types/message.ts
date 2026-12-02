import { Timestamp } from "firebase/firestore";
import type { TaskStatus } from "@/types/task";

/* ------------------------------------------------------------------ */
/*  Messages Schema                                                    */
/*                                                                     */
/*  One collection carries three things that look different on screen  */
/*  and are the same record underneath: a 1:1 thread, a named group,   */
/*  and the org's announcements channel. What separates them is `type` */
/*  and who is allowed to write — not a different shape, and not a     */
/*  different collection.                                              */
/*                                                                     */
/*  Modelling them apart would mean three left-rail queries, three     */
/*  rule blocks, and three answers to "what was the last thing said    */
/*  here". One collection with a discriminant gives one of each.       */
/* ------------------------------------------------------------------ */

/**
 * `dm` and `group` carry a participant list. `townhall` and `channel`
 * deliberately do not — see `participantIds` below.
 *
 * A `channel` belongs to a team, and a team in OrbitOS is a department.
 * Like Town Hall, its membership is derived rather than stored: whoever
 * is filed in the department right now, plus the people who sit above
 * every department (Owners and Executives). Moving someone between
 * departments moves them between channels with no second write.
 */
export type ConversationType = "dm" | "group" | "townhall" | "channel";

/**
 * The channel every team starts with. One per department, materialized
 * the first time somebody in it opens Messages, and never archived or
 * renamed — it is the team's front door.
 */
export const GENERAL_CHANNEL_NAME = "General";

/**
 * What the announcements channel is called.
 *
 * Stored on the document like any other conversation name, so the left
 * rail and the thread header read it the same way they read a group
 * name — but defined here because it is fixed, not chosen: there is one
 * per org and nobody renames it. Kept out of `actions/messages` because
 * a "use server" file may only export async functions.
 */
export const TOWN_HALL_NAME = "Town Hall";

/**
 * The live call in a conversation, or the absence of one.
 *
 * Stored ON the conversation rather than in the `calls` collection, and
 * the two are deliberately different records.
 *
 * A DIRECT call is one person ringing another: it has a caller, a
 * callee, and an answer, and `OrbitCall` exists to hold that answer. A
 * GROUP call has none of those. Nobody is summoned — a room is opened
 * beside a thread, and whoever is in the thread may walk into it. The
 * only questions it answers are "is one running" and "who is in it",
 * and both belong to the conversation.
 *
 * Keeping it here also settles two things for free. Membership is
 * already `participantIds`, so there is no second answer to who may
 * join. And the left rail is already listening to every conversation
 * this person is in, so a live call shows up there without a new query
 * — the same bargain `lastMessagePreview` makes.
 *
 * Server-owned. `firestore.rules` does not list it among the keys a
 * client may write, so a browser cannot open a room, add itself to one,
 * or hang up on the room.
 */
export interface ConversationCall {
  /** Opaque room capability — see `lib/calls/room-id`. */
  roomId: string;

  startedBy: string;
  /** Denormalized for the banner, same contract as `participantNames`. */
  startedByName: string;
  startedAt: Timestamp;

  /**
   * Who is in the room right now, uid to name.
   *
   * A best-effort account, not an authority: a browser that dies mid
   * call never sends its goodbye, so a name can linger here after its
   * owner has gone. It drives an avatar row, which is allowed to be a
   * beat stale, and nothing that decides permission.
   */
  participants: Record<string, string>;

  /**
   * When the provider stops serving the room.
   *
   * This is what makes the absence of a cleanup job safe. A call whose
   * last participant closed their laptop is never explicitly ended, so
   * without a deadline it would read as live forever — in the rail, in
   * the header, and in the workspace's concurrency count. Past this
   * moment `groupCallLive` says no, and everything downstream agrees.
   */
  expiresAt: Timestamp;
}

export interface Conversation {
  id: string;
  orgId: string;
  type: ConversationType;

  /** null for a dm — the other person's name IS the title. */
  name: string | null;

  /**
   * Who is in this thread, for `dm` and `group` only.
   *
   * Town Hall leaves this empty, because its membership is "everyone
   * currently in the org" and that changes as people join and leave.
   * Keeping an array in sync would need a write on every invite
   * acceptance and every removal, and there is no Cloud Function here to
   * hook either. Town Hall access is derived instead, the same way
   * `tasks` and `events` derive it: `isInOrg` / `isOwner` against the
   * live `users/{uid}` doc.
   */
  participantIds: string[];

  /**
   * Names captured at creation, same contract as `guestNames` on an
   * engagement: the left rail renders a list of threads without joining
   * every one of them back to the directory.
   *
   * This is a cache for a title, never an authority. Who may read or
   * post is decided from `participantIds` and the live user doc.
   */
  participantNames: Record<string, string>;

  createdBy: string;
  createdAt: Timestamp;

  /**
   * The "what happened last" trio. Denormalized so the left rail never
   * opens a `messages` subcollection just to draw itself — thirty
   * threads would otherwise be thirty extra listeners.
   */
  lastMessageAt: Timestamp | null;
  lastMessagePreview: string | null;
  lastMessageBy: string | null;

  /**
   * When each participant last read this thread, keyed by uid. Drives
   * the unread dot, and is the only per-person state on the document —
   * which is why the rules let a member edit their own key and no one
   * else's.
   */
  lastReadAt: Record<string, Timestamp>;

  /**
   * When each participant's OrbitOS last received the thread's newest
   * message, keyed by uid: an open tab on any of their devices saw it.
   * The "Delivered" half of a receipt; `lastReadAt` is the "Read" half.
   * Absent on threads from before receipts, and on anyone who hasn't
   * received anything since. Same own-key-only rule as `lastReadAt`.
   */
  lastDeliveredAt?: Record<string, Timestamp>;

  /**
   * When each person last cleared this thread from their own rail,
   * keyed by uid.
   *
   * Per-participant, and that is the whole design. A dm belongs to two
   * people: tidying your own list must not reach across and delete the
   * other person's copy of what was said. So clearing hides the thread
   * for you and touches nothing for them — the same bargain
   * `lastReadAt` makes, enforced by the same rule.
   *
   * It hides rather than deletes, and it is dated rather than a flag:
   * a new message is newer than the mark, so the thread comes back on
   * its own. You cleared what had been said, not the relationship.
   *
   * Absent on conversations created before this existed, which reads as
   * "never cleared" and needs no migration.
   */
  clearedAt?: Record<string, Timestamp>;

  /**
   * The call running in this thread, if one is. Groups only — a dm
   * rings (see `OrbitCall`) and Town Hall is a notice board.
   *
   * Absent on every conversation written before this existed, which
   * reads as "no call" and needs no migration.
   */
  activeCall?: ConversationCall | null;

  /**
   * Whether `activeCall` is set — the same fact, in a shape Firestore
   * can filter on.
   *
   * Redundant on purpose, and it is the only denormalization here that
   * exists for the database rather than for a reader. The workspace's
   * concurrency ceiling has to count live calls, and counting them off
   * `activeCall` means an inequality against a map, which drags in a
   * composite index and puts this query in a different class from every
   * other subscription in the app. A boolean keeps it equality-only.
   *
   * Written in the same update as `activeCall`, always, so the two
   * cannot drift. `groupCallLive` is what decides whether a call is
   * really live — this field only says a document is worth looking at.
   */
  callActive?: boolean;

  /**
   * Town Hall only: the company's picture, set by an owner. Town Hall is
   * the workspace's public face inside the app, so it carries the logo
   * rather than a megaphone once somebody has uploaded one.
   *
   * Server-written, like `name` — the rules keep both out of the keys a
   * client may touch.
   */
  photoURL?: string | null;
  /** The Cloudinary asset behind `photoURL`, so a replaced logo can be removed. */
  photoPublicId?: string | null;

  /**
   * Channels only: the team (department) the channel belongs to. Who may
   * read it is decided against this and the reader's live user doc —
   * see `canReadConversation`. Absent on every other type.
   */
  departmentId?: string | null;

  /** Channels only: one line on what the channel is for. */
  description?: string | null;

  /** Channels only: true for the team's General channel. */
  isDefaultChannel?: boolean;

  /**
   * Channels only: when it was archived. An archived channel keeps its
   * history and can still be read, but nobody posts in it and it leaves
   * the team's list. Absent or null reads as live.
   */
  archivedAt?: Timestamp | null;

  /**
   * When each person was last @mentioned here, keyed by uid. Written
   * only by the server after it checks the person may read the thread,
   * so the rail can show an @ until they have read past it.
   */
  mentionedAt?: Record<string, Timestamp>;

  /** Town Hall only: notices owners have pinned, newest pin first. */
  pinnedMessageIds?: string[];

  /**
   * Whether the last message was posted as the company rather than as
   * the owner who wrote it — so the rail can name the company instead of
   * the person.
   */
  lastMessageAsCompany?: boolean;
}

/**
 * A picture carried by a message — a GIF, a sticker, or an image
 * somebody pasted or attached.
 *
 * Stored by REFERENCE, not by value: the bytes stay on the provider's
 * CDN and the message holds a URL. That is what keeps a 3MB reaction
 * out of Firestore, where every participant's listener would pay to
 * download it.
 *
 * The dimensions travel with it so the thread can reserve the right box
 * before the image loads. Without them every incoming picture reflows
 * the transcript out from under whoever is reading it.
 *
 * The two shapes share one key set on purpose. A message renders an
 * attachment without caring where it came from, and one field list
 * means one `hasOnly` in the rules and one structural check in
 * `lib/messages/attachment`.
 */
export type MessageAttachment = GiphyAttachment | ImageAttachment | FileAttachment;

/** A GIF or sticker picked from the catalogue. Written by the client. */
export interface GiphyAttachment {
  kind: "gif" | "sticker";
  /** The animated file. */
  url: string;
  /** A smaller still or low-res loop, for the grid and for slow links. */
  previewUrl: string;
  width: number;
  height: number;
  /** What it shows, for anyone who cannot see it. */
  alt: string;
  provider: "giphy";
  /** The provider's own id, so a duplicate send is recognisable. */
  providerId: string;
}

/**
 * A screenshot or photo the sender uploaded — pasted into the composer
 * or attached from disk.
 *
 * Written ONLY by `sendImageMessageAction` on the Admin SDK, for the
 * reason `taskRef` is. The URL becomes an `<img src>` in every
 * participant's browser, and `firestore.rules` pins client-written
 * attachments to GIPHY's CDN because a free-form URL is a tracking
 * pixel. Our own Cloudinary account is not something the rules can
 * name — the cloud name is deployment config — so the server builds
 * the URL from a `public_id` it signed for, and the client never gets
 * to write one.
 *
 * `previewUrl` is a width-limited, auto-format rendition for the
 * transcript; `url` is the full-size original for anyone who clicks.
 */
export interface ImageAttachment {
  kind: "image";
  url: string;
  previewUrl: string;
  width: number;
  height: number;
  alt: string;
  provider: "cloudinary";
  /** Cloudinary's `public_id`, under `chat/{orgId}/{conversationId}/`. */
  providerId: string;
}

/**
 * A document — a PDF, a spreadsheet, a deck — sent into a thread.
 *
 * Unlike a picture it carries NO url. It is stored on Cloudinary as
 * `authenticated`, which refuses any request this server did not sign,
 * and each download is minted by `getChatFileUrlAction` after checking
 * the person may read the thread. A url stored here would be a key to
 * the document that outlived anyone's access to the conversation.
 *
 * Written ONLY by `sendFileMessageAction`, for the reason an
 * `ImageAttachment` is: the rules refuse every client-written kind but
 * a GIF or a sticker.
 */
export interface FileAttachment {
  kind: "file";
  /** As the sender's computer named it, cleaned — see `cleanFileName`. */
  name: string;
  /** Bytes, as Cloudinary reported them. */
  size: number;
  provider: "cloudinary";
  /** Cloudinary's `public_id`, under `chatfiles/{orgId}/{conversationId}/`. */
  providerId: string;
}

/**
 * How many pictures a workspace has uploaded into chat this month.
 *
 * Lives on `organizations/{orgId}.chatImageUsage`, server-owned, the
 * same bargain `transcriptUsage` makes: the counter IS the quota, so a
 * client that could write it could reset it. A record from a previous
 * month reads as zero — see `readChatImageUsage`.
 */
export interface ChatImageUsage {
  /** "YYYY-MM", UTC — `periodKeyFor` in `types/transcript`. */
  periodKey: string;
  images: number;
  /** Bytes as reported at upload, for the bill rather than for a limit. */
  bytes: number;
}

export const EMPTY_CHAT_IMAGE_USAGE: ChatImageUsage = {
  periodKey: "",
  images: 0,
  bytes: 0,
};

/**
 * A task carried into a conversation, so the thread can be about it.
 *
 * By REFERENCE and by SNAPSHOT at once, and the pair is the whole
 * design. `taskId` and `projectId` are the reference — the card opens
 * the live directive, which is where its real state lives. The rest is
 * a snapshot of how the task looked at the moment it was forwarded, so
 * a thread from March still reads as the conversation it was: "why is
 * this still IDLE" makes no sense against a card that has quietly
 * caught up with the task.
 *
 * Same contract as `participantNames` and `lastMessagePreview` — a
 * cache for a label, never an authority. The card says when it was
 * taken, and the link is how you find out what is true now.
 *
 * Written ONLY by `forwardTaskAction` on the Admin SDK. `firestore.rules`
 * does not list `taskRef` among the keys a client may write on a
 * message, so a browser cannot mint one — which is what lets the card
 * be drawn as a quotation of a real directive rather than as text
 * somebody typed.
 */
export interface MessageTaskRef {
  taskId: string;
  /** Where the card links back to. */
  projectId: string;

  /* ---- The snapshot. Taken on the server from the task document. ---- */

  title: string;
  status: TaskStatus;
  /** "YYYY-MM-DD", or null for a directive with no horizon. */
  dueDateKey: string | null;
  /** Names at forward time, so an unassigned task reads as unassigned. */
  assigneeNames: string[];
  isBlocked: boolean;
}

export interface Message {
  id: string;
  senderId: string;
  createdAt: Timestamp;

  /**
   * The written part. May be empty when the message is only a picture —
   * but a message with neither text nor attachment is not a message,
   * and both the client and the rules refuse it.
   */
  text: string;

  /** null for an ordinary written message. */
  attachment: MessageAttachment | null;

  /**
   * The directive this message is about, when it was forwarded from a
   * project rather than typed. null on every ordinary message.
   *
   * A forwarded task may travel with no words — "look at this" is what
   * the card already says — so unlike an attachment it satisfies the
   * "a message must say something" test on its own.
   */
  taskRef?: MessageTaskRef | null;

  /**
   * Town Hall only: shown under the company's name and picture instead
   * of the owner who wrote it. Absent reads as false.
   */
  asCompany?: boolean;

  /**
   * The message in this thread that this one answers. Only the id is
   * stored, never a copy of what it said: the quote is drawn from the
   * message itself, so it cannot be put in somebody's mouth, and an
   * edit or a withdrawal shows in every reply to it.
   */
  replyToId?: string | null;

  /**
   * Who this message names with an @mention, by uid. Pushed to, and
   * highlighted in the text. Absent on messages that name nobody.
   * See `lib/messages/mentions`.
   */
  mentions?: string[];

  /**
   * Reactions, keyed by the person who left them. Each person may
   * change their own key and nobody else's — see `lib/messages/reactions`.
   * Absent on a message nobody has reacted to.
   */
  reactions?: Record<string, string[]>;

  /**
   * Client-side only, never stored: written on this device and not yet
   * acknowledged by the server. Drives the "Sending…" receipt.
   */
  pending?: boolean;

  editedAt: Timestamp | null;

  /**
   * Soft delete, same reasoning as a cancelled engagement: the thread is
   * a record of a conversation, and a hole in it is worse than a line
   * saying something was withdrawn.
   */
  deletedAt: Timestamp | null;
}

/**
 * A conversation as the left rail needs it: the thread plus the two
 * things only the viewer can answer.
 */
export interface ConversationSummary extends Conversation {
  /** Resolved per viewer — the other person for a dm, `name` otherwise. */
  title: string;
  unread: boolean;
}

/**
 * One change to a message, as Internal Management's history view gets it.
 *
 * Kept in `conversations/{id}/history`, which no client can read.
 * Internal Management reaches it through `getMessageHistoryAction`, and
 * everyone else never learns it exists. That is what lets an edit carry
 * no "edited" mark and a delete leave no placeholder: the record of the
 * change lives somewhere only one person can open.
 *
 * Times are plain millis because this crosses a server action boundary,
 * where a Firestore Timestamp does not survive.
 */
export interface MessageHistoryEntry {
  id: string;
  messageId: string;
  /** `edited`: `text` is the wording before the change. `deleted`: the whole message as it stood. */
  kind: "edited" | "deleted";
  /** Who made the change — the sender for an edit, an owner for a delete. */
  actorId: string;
  atMs: number;
  senderId: string;
  sentAtMs: number;
  text: string;
  attachment: MessageAttachment | null;
  taskRef: MessageTaskRef | null;
  /** Posted under the company's name — the history view still shows who. */
  asCompany: boolean;
}
