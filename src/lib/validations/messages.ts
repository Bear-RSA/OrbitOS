import { z } from "zod";

/* ------------------------------------------------------------------ */
/*  Message Validation                                                 */
/*                                                                     */
/*  Shapes only, the same split `lib/validations/call` makes. Whether  */
/*  the people named share an org, and whether the caller may post in  */
/*  the thread, are decided in `lib/messages/access` against facts     */
/*  read on the server — a zod schema cannot know those.               */
/* ------------------------------------------------------------------ */

/**
 * How long one message may be.
 *
 * Generous enough for a paragraph of brief, short enough that a pasted
 * document is refused at the field rather than becoming a row every
 * participant's listener has to download for the rest of the thread's
 * life.
 */
export const MAX_MESSAGE_LENGTH = 4_000;

export const MAX_GROUP_NAME_LENGTH = 60;

/**
 * Bodies in one group.
 *
 * Not a tier limit and not a cost ceiling — messages bill nothing per
 * head. It bounds the `participantIds` array, which is read by every
 * rule evaluation on the document and denormalized into
 * `participantNames`, so an unbounded list would make every read of the
 * thread heavier for everyone in it.
 */
export const MAX_GROUP_PARTICIPANTS = 50;

/**
 * How much of a message is copied onto the conversation for the left
 * rail. Long enough to recognise the thread, short enough that the
 * preview never becomes a second copy of the message.
 */
export const MESSAGE_PREVIEW_LENGTH = 140;

/** A uid is opaque to us; only its shape is worth asserting. */
const uid = z.string().trim().min(1, "Required").max(128, "Not a valid user.");

export const conversationIdSchema = z.string().trim().min(1).max(1_500);

/** A Firestore auto id, the only kind a message is ever given. */
export const messageIdSchema = z.string().regex(/^[A-Za-z0-9]{20}$/);

export const messageTextSchema = z
  .string()
  .trim()
  .min(1, "Write something first.")
  .max(MAX_MESSAGE_LENGTH, "That message is too long.");

export const openDmSchema = z.object({
  targetUid: uid,
});

export const createGroupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Give the group a name.")
    .max(MAX_GROUP_NAME_LENGTH, "That name is too long."),
  /* The creator is added by the action from the session, never sent —
     so this is the list of OTHER people and the bound is one short. */
  participantUids: z
    .array(uid)
    .min(1, "Choose at least one other person.")
    .max(MAX_GROUP_PARTICIPANTS - 1, "That is too many people for one group."),
});

/**
 * How much may ride along with a forwarded task.
 *
 * Shorter than a message on purpose. The card carries the substance;
 * this is the sentence that says why it landed in your thread, and a
 * field that invites a paragraph turns the card into a footnote.
 */
export const MAX_FORWARD_NOTE_LENGTH = 500;

export const forwardTaskSchema = z.object({
  taskId: z.string().trim().min(1, "Required").max(128, "Not a valid task."),
  conversationId: conversationIdSchema,
  /* Optional, and that is the point: the card already says what it is,
     so forwarding with nothing to add must not be a validation error. */
  note: z
    .string()
    .trim()
    .max(MAX_FORWARD_NOTE_LENGTH, "That note is too long.")
    .optional()
    .default(""),
});

export const sendMessageSchema = z.object({
  conversationId: conversationIdSchema,
  text: messageTextSchema,
});

/** The message a sender's browser just wrote, named for its push. */
export const notifyMessageSchema = z.object({
  conversationId: conversationIdSchema,
  /* Firestore's auto ids: twenty letters and digits. */
  messageId: z.string().regex(/^[A-Za-z0-9]{20}$/),
});

/**
 * What the browser reports back after uploading a picture to Cloudinary.
 *
 * Shape only. Whether `publicId` is one the server signed for this
 * conversation is decided in `sendImageMessageAction` against the
 * caller's org — a schema cannot know that, and it is the check that
 * matters.
 */
export const sendImageMessageSchema = z.object({
  conversationId: conversationIdSchema,
  publicId: z.string().trim().min(1).max(300),
  /* The client's account of the stored dimensions. Trusted only as far
     as reserving a box in the transcript — a lie here mis-sizes the
     sender's own message and nothing else. */
  width: z.number().int().min(1).max(4_000),
  height: z.number().int().min(1).max(4_000),
  /* Bytes as Cloudinary reported them, for the usage record. */
  bytes: z.number().int().min(1),
  /** A caption is optional — a screenshot usually speaks for itself. */
  text: z.string().trim().max(MAX_MESSAGE_LENGTH, "That message is too long.").optional().default(""),
  /** Town Hall only, owners only — checked in the action. */
  asCompany: z.boolean().optional().default(false),
  /** The message this picture answers, if any. */
  replyToId: messageIdSchema.nullable().optional().default(null),
  /** Who the caption names. Checked against the thread before any push. */
  mentions: z.array(z.string().min(1).max(128)).max(20).optional().default([]),
});

/** What the browser reports back after uploading a document. Shape only. */
export const sendFileMessageSchema = z.object({
  conversationId: conversationIdSchema,
  publicId: z.string().trim().min(1).max(300),
  name: z.string().trim().min(1).max(300),
  bytes: z.number().int().min(1),
  text: z.string().trim().max(MAX_MESSAGE_LENGTH, "That message is too long.").optional().default(""),
  asCompany: z.boolean().optional().default(false),
  replyToId: messageIdSchema.nullable().optional().default(null),
  mentions: z.array(z.string().min(1).max(128)).max(20).optional().default([]),
});

export type OpenDmInput = z.infer<typeof openDmSchema>;
export type CreateGroupInput = z.infer<typeof createGroupSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;
export type ForwardTaskInput = z.infer<typeof forwardTaskSchema>;
export type SendImageMessageInput = z.infer<typeof sendImageMessageSchema>;

/** Trims a message down to what the left rail shows. */
export function messagePreview(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length <= MESSAGE_PREVIEW_LENGTH
    ? flat
    : `${flat.slice(0, MESSAGE_PREVIEW_LENGTH - 1)}…`;
}

/** One message, named by its thread and its Firestore auto id. */
export const messageRefSchema = z.object({
  conversationId: conversationIdSchema,
  messageId: messageIdSchema,
});

export const editMessageSchema = messageRefSchema.extend({
  text: messageTextSchema,
});

/**
 * How many notices Town Hall can pin at once. Few on purpose: a pinned
 * strip with ten items is a second transcript, and the point of a pin is
 * that it is the thing you cannot miss.
 */
export const MAX_PINNED_NOTICES = 3;

export const MAX_TOWN_HALL_NAME_LENGTH = 60;

export const pinMessageSchema = messageRefSchema.extend({
  pinned: z.boolean(),
});

export const townHallProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Give Town Hall a name.")
    .max(MAX_TOWN_HALL_NAME_LENGTH, "That name is too long."),
  /* undefined keeps the picture, null removes it, a string replaces it
     with the asset the server just signed. */
  photoPublicId: z.string().trim().min(1).max(300).nullable().optional(),
});

/* ------------------------------------------------------------------ */
/*  Channels                                                           */
/* ------------------------------------------------------------------ */

export const MAX_CHANNEL_NAME_LENGTH = 50;
export const MAX_CHANNEL_DESCRIPTION_LENGTH = 200;

/**
 * Live channels in one team. Not a tier limit — it bounds the team's
 * list in the rail, which every member of the team holds open.
 */
export const MAX_CHANNELS_PER_TEAM = 30;

const channelName = z
  .string()
  .trim()
  .min(1, "Give the channel a name.")
  .max(MAX_CHANNEL_NAME_LENGTH, "That name is too long.");

const channelDescription = z
  .string()
  .trim()
  .max(MAX_CHANNEL_DESCRIPTION_LENGTH, "That description is too long.");

/** A department id: a Firestore auto id, or anything safe as a path segment. */
const departmentIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,128}$/, "Not a valid team.");

export const createChannelSchema = z.object({
  departmentId: departmentIdSchema,
  name: channelName,
  description: channelDescription.optional().default(""),
});

export const updateChannelSchema = z.object({
  conversationId: conversationIdSchema,
  name: channelName,
  description: channelDescription.optional().default(""),
});

export const archiveChannelSchema = z.object({
  conversationId: conversationIdSchema,
  archived: z.boolean(),
});

/** Two channels in one team are told apart by name, ignoring case and spacing. */
export function channelNameKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

export type CreateChannelInput = z.infer<typeof createChannelSchema>;
export type UpdateChannelInput = z.infer<typeof updateChannelSchema>;
