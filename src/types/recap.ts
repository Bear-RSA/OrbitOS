import type { Timestamp } from "firebase/firestore";

/* ------------------------------------------------------------------ */
/*  Meeting recap                                                      */
/*                                                                     */
/*  What a finished transcript says, in the shape a person acts on:    */
/*  a few sentences of what happened, what was decided, and who said   */
/*  they would do what. Teams calls this a recap; it is the half of a  */
/*  meeting people actually come back for.                             */
/*                                                                     */
/*  Stored ON the transcript document (`transcripts/{roomId}.recap`)   */
/*  rather than in a collection of its own. A recap has exactly one    */
/*  transcript, the same readers as that transcript, and no life after */
/*  it — a second collection would be a second answer to who may read. */
/*                                                                     */
/*  Generated once per meeting and shared. Whoever asks first pays for */
/*  it on the workspace's allowance; everyone after reads the copy.    */
/* ------------------------------------------------------------------ */

/** One thing somebody said they would do. */
export interface RecapActionItem {
  /** Short and imperative, so it reads as a task title as it stands. */
  title: string;
  /** Who took it, as the transcript names them. Null when nobody did. */
  ownerName: string | null;
  /**
   * The same person resolved to a member, when the name matched someone
   * who was in the call. Lets "Make it a task" assign it without asking.
   */
  ownerUid: string | null;
  /** A deadline said out loud, in the words used ("Friday"). */
  due: string | null;
}

export interface RecapContent {
  /** Two to four sentences. */
  summary: string;
  keyPoints: string[];
  decisions: string[];
  actionItems: RecapActionItem[];
}

/**
 * `generating` is a claim, not a result: it stops two people pressing
 * Recap at once from paying for two. A claim older than
 * `RECAP_CLAIM_TTL_MS` is treated as abandoned.
 */
export type RecapStatus = "generating" | "ready" | "failed";

export interface StoredRecap extends Partial<RecapContent> {
  status: RecapStatus;
  claimedAt?: Timestamp;
  generatedAt?: Timestamp;
  generatedBy?: string;
  /** True when the transcript was longer than one recap reads. */
  clipped?: boolean;
  error?: string;
}

/** What the client gets back: the content, plus whether it is partial. */
export interface RecapPayload extends RecapContent {
  generatedAt: number;
  clipped: boolean;
}

/** Monthly counter at `organizations/{orgId}.recapUsage`. */
export interface RecapUsage {
  periodKey: string;
  recaps: number;
}
