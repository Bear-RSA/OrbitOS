/* ------------------------------------------------------------------ */
/*  @mentions                                                          */
/*                                                                     */
/*  A mention is written into the text as `@Full Name`, and the uids   */
/*  it names are stored beside the text in `mentions`. The text is     */
/*  for people; the list is what the server pushes to and what the     */
/*  thread highlights.                                                 */
/*                                                                     */
/*  The list is checked against the text before it is sent: a mention  */
/*  picked from the menu and then typed over is not a mention any       */
/*  more, and must not buzz somebody's phone about a sentence that no   */
/*  longer names them.                                                 */
/*                                                                     */
/*  Pure, so the composer, the thread and the server all agree.        */
/* ------------------------------------------------------------------ */

/** How many people one message can name. Bounds the push fan-out. */
export const MAX_MENTIONS = 20;

/** How many people the menu offers at once. */
export const MENTION_MENU_SIZE = 6;

export interface Mentionable {
  uid: string;
  name: string;
}

/**
 * The `@query` the caret is inside, if any.
 *
 * Only at the start of the text or after whitespace, so an email address
 * does not open the menu. The query may hold one space — "@Sarah Ko" is
 * how people type a full name — but not a line break.
 */
export function mentionQueryAt(
  text: string,
  caret: number
): { start: number; query: string } | null {
  const before = text.slice(0, caret);
  const match = /(^|\s)@([^\s@]*(?: [^\s@]*)?)$/.exec(before);
  if (!match) return null;
  const query = match[2];
  if (query.length > 40) return null;
  return { start: caret - query.length - 1, query };
}

/**
 * Who the menu offers for a query: names that start with it first, then
 * names with a word that starts with it, then the rest that contain it.
 */
export function mentionCandidates<T extends Mentionable>(
  people: readonly T[],
  query: string,
  limit = MENTION_MENU_SIZE
): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return people.slice(0, limit);

  const rank = (name: string): number => {
    const n = name.toLowerCase();
    if (n.startsWith(q)) return 0;
    if (n.split(/\s+/).some((word) => word.startsWith(q))) return 1;
    if (n.includes(q)) return 2;
    return -1;
  };

  return people
    .map((person) => ({ person, score: rank(person.name) }))
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => a.score - b.score || a.person.name.localeCompare(b.person.name))
    .slice(0, limit)
    .map((entry) => entry.person);
}

/** The text with `@query` at `start` replaced by the person's name and one space. */
export function insertMention(
  text: string,
  start: number,
  caret: number,
  name: string
): { text: string; caret: number } {
  const rest = text.slice(caret);
  /* One space after the name — reusing the one already there rather than
     doubling it when the pick lands mid-sentence. */
  const spaced = /^\s/.test(rest);
  const inserted = spaced ? `@${name}` : `@${name} `;
  return {
    text: text.slice(0, start) + inserted + rest,
    caret: start + inserted.length + (spaced ? 1 : 0),
  };
}

function containsMention(text: string, name: string): boolean {
  const token = `@${name}`;
  let from = 0;
  for (;;) {
    const at = text.indexOf(token, from);
    if (at === -1) return false;
    const before = at === 0 ? "" : text[at - 1];
    const after = text[at + token.length] ?? "";
    /* A whole token: not inside an email, and not the front of a longer
       name ("@Sam" inside "@Samantha"). */
    if ((before === "" || /\s/.test(before)) && !/[\p{L}\p{N}_-]/u.test(after)) return true;
    from = at + token.length;
  }
}

/**
 * The uids still named in the text, from the people picked in the menu.
 * De-duplicated, in the order they were picked, capped at `MAX_MENTIONS`.
 */
export function resolveMentions(text: string, picked: readonly Mentionable[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const person of picked) {
    if (seen.has(person.uid) || !person.name) continue;
    if (containsMention(text, person.name)) {
      seen.add(person.uid);
      out.push(person.uid);
    }
    if (out.length >= MAX_MENTIONS) break;
  }
  return out;
}

export type MentionSegment =
  | { kind: "text"; text: string }
  | { kind: "mention"; text: string; uid: string };

/**
 * Splits a message into plain text and the mentions in it, for drawing.
 *
 * Only names the message actually stored as mentions are highlighted —
 * typing "@Sarah" by hand without picking her is a sentence, not a
 * notification, and the thread should not pretend otherwise. Longer
 * names are matched first, so "@Sam Lee" wins over "@Sam".
 */
export function splitMentions(
  text: string,
  mentioned: readonly Mentionable[]
): MentionSegment[] {
  const names = mentioned
    .filter((m) => m.name)
    .sort((a, b) => b.name.length - a.name.length);
  if (names.length === 0 || !text.includes("@")) return [{ kind: "text", text }];

  const segments: MentionSegment[] = [];
  let buffer = "";
  let i = 0;

  outer: while (i < text.length) {
    if (text[i] === "@" && (i === 0 || /\s/.test(text[i - 1]))) {
      for (const person of names) {
        const token = `@${person.name}`;
        const after = text[i + token.length] ?? "";
        if (text.startsWith(token, i) && !/[\p{L}\p{N}_-]/u.test(after)) {
          if (buffer) segments.push({ kind: "text", text: buffer });
          buffer = "";
          segments.push({ kind: "mention", text: token, uid: person.uid });
          i += token.length;
          continue outer;
        }
      }
    }
    buffer += text[i];
    i += 1;
  }
  if (buffer) segments.push({ kind: "text", text: buffer });
  return segments;
}

/** A stored `mentions` value read defensively: strings only, bounded. */
export function readMentions(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v): v is string => typeof v === "string" && v.length > 0 && v.length <= 128)
    .slice(0, MAX_MENTIONS);
}
