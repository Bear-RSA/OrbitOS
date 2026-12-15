/* ------------------------------------------------------------------ */
/*  Reactions                                                          */
/*                                                                     */
/*  Stored on the message as `reactions: { [uid]: emoji[] }` — keyed   */
/*  by PERSON, not by emoji, and that is the design. It is the same    */
/*  bargain `lastReadAt` makes: a reader may change their own key and  */
/*  nobody else's, which `firestore.rules` can say in one line. Keyed  */
/*  by emoji, the rule would have to prove that a write added or       */
/*  removed only the caller's uid from an array it cannot loop over.   */
/*                                                                     */
/*  The palette is fixed, and the rules hold the same list. A reaction */
/*  is a gesture, not a message: a free-form string here would be a    */
/*  second, unbounded text field on somebody else's message.           */
/* ------------------------------------------------------------------ */

/**
 * The reactions anyone can leave. Mirrored, in this order, in
 * `firestore.rules` — `reactions.test.ts` checks the two agree.
 */
export const REACTION_PALETTE = [
  "👍",
  "❤️",
  "😂",
  "😮",
  "😢",
  "🎉",
  "🙏",
  "👀",
  "✅",
  "🔥",
  "💯",
  "👏",
] as const;

export type Reaction = (typeof REACTION_PALETTE)[number];

export function isReaction(value: unknown): value is Reaction {
  return typeof value === "string" && (REACTION_PALETTE as readonly string[]).includes(value);
}

export interface ReactionTally {
  emoji: Reaction;
  /** Who left it, in the order their keys were read. */
  uids: string[];
}

/**
 * The reactions on a message, one chip per emoji, in palette order so a
 * row of chips does not reshuffle every time somebody adds one.
 *
 * Read defensively: anything off the palette, or not a list, is skipped
 * rather than drawn.
 */
export function tallyReactions(value: unknown): ReactionTally[] {
  if (!value || typeof value !== "object") return [];
  const byEmoji = new Map<Reaction, string[]>();

  for (const [uid, list] of Object.entries(value as Record<string, unknown>)) {
    if (!Array.isArray(list)) continue;
    for (const emoji of new Set(list)) {
      if (!isReaction(emoji)) continue;
      const uids = byEmoji.get(emoji) ?? [];
      uids.push(uid);
      byEmoji.set(emoji, uids);
    }
  }

  return REACTION_PALETTE.filter((emoji) => byEmoji.has(emoji)).map((emoji) => ({
    emoji,
    uids: byEmoji.get(emoji)!,
  }));
}

/** Whether this person has already left this reaction. */
export function hasReacted(value: unknown, uid: string, emoji: Reaction): boolean {
  if (!value || typeof value !== "object") return false;
  const mine = (value as Record<string, unknown>)[uid];
  return Array.isArray(mine) && mine.includes(emoji);
}

/** "Sarah, Marcus and 2 others", for the chip's tooltip. */
export function reactorsLabel(names: readonly string[]): string {
  if (names.length === 0) return "";
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  if (names.length === 3) return `${names[0]}, ${names[1]} and ${names[2]}`;
  return `${names[0]}, ${names[1]} and ${names.length - 2} others`;
}
