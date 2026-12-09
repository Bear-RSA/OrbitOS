/* ------------------------------------------------------------------ */
/*  Subtasks and comment mentions                                      */
/*                                                                     */
/*  Pure rules shared by the server writes and the UI, so the limits   */
/*  a person sees are the limits the server enforces.                  */
/* ------------------------------------------------------------------ */

/** Most checklist lines on one task. Past this it is a project, not a task. */
export const MAX_SUBTASKS = 50;
export const MAX_SUBTASK_TITLE = 200;

export interface SubtaskLike {
  id: string;
  title: string;
  done: boolean;
}

/** A subtask title cleaned for storage, or the reason it cannot be stored. */
export function cleanSubtaskTitle(input: unknown): { title: string } | { error: string } {
  if (typeof input !== "string" || !input.trim()) return { error: "Subtasks need a title." };
  const title = input.trim().replace(/\s+/g, " ");
  if (title.length > MAX_SUBTASK_TITLE) {
    return { error: `Subtasks are limited to ${MAX_SUBTASK_TITLE} characters.` };
  }
  return { title };
}

/** "2/5", or null when there is no checklist. */
export function subtaskProgress(subtasks: SubtaskLike[] | undefined | null): {
  done: number;
  total: number;
} | null {
  if (!subtasks || subtasks.length === 0) return null;
  return { done: subtasks.filter((s) => s.done).length, total: subtasks.length };
}

export function newSubtaskId(): string {
  return `sub_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/* ------------------------------------------------------------------ */
/*  Mentions                                                           */
/* ------------------------------------------------------------------ */

export interface Mentionable {
  id: string;
  name: string;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * The people a comment names with "@Full Name".
 *
 * Read from the text rather than trusted from the composer, so pasting
 * a comment or typing a name by hand mentions the same people as
 * picking them from the list. Longest names first, so "@Ann Lee" is
 * not also read as a mention of "Ann".
 */
export function mentionsIn(text: string, people: Mentionable[]): string[] {
  const found: string[] = [];
  let remaining = text;
  const byLength = [...people]
    .filter((p) => p.name && p.name.trim())
    .sort((a, b) => b.name.length - a.name.length);
  for (const person of byLength) {
    const pattern = new RegExp(`@${escapeRegExp(person.name.trim())}(?![\\w])`, "gi");
    if (pattern.test(remaining)) {
      found.push(person.id);
      remaining = remaining.replace(pattern, " ");
    }
  }
  return found;
}

/**
 * Splits a comment into plain text and mention pieces, for display.
 * Only names in `people` are highlighted; any other "@word" stays text.
 */
export function splitMentions(
  text: string,
  people: Mentionable[]
): { text: string; mention?: string }[] {
  const names = people
    .map((p) => p.name?.trim())
    .filter((name): name is string => Boolean(name))
    .sort((a, b) => b.length - a.length);
  if (names.length === 0 || !text.includes("@")) return [{ text }];

  const pattern = new RegExp(`@(${names.map(escapeRegExp).join("|")})(?![\\w])`, "gi");
  const pieces: { text: string; mention?: string }[] = [];
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start > last) pieces.push({ text: text.slice(last, start) });
    const person = people.find((p) => p.name?.trim().toLowerCase() === match[1].toLowerCase());
    pieces.push({ text: match[0], mention: person?.id });
    last = start + match[0].length;
  }
  if (last < text.length) pieces.push({ text: text.slice(last) });
  return pieces;
}

/**
 * The partial name being typed after an "@" at the caret, or null.
 * "Ask @jo" → "jo". An "@" inside a word (an email address) does not count.
 */
export function mentionQueryAt(text: string, caret: number): { query: string; start: number } | null {
  const before = text.slice(0, caret);
  const at = before.lastIndexOf("@");
  if (at < 0) return null;
  if (at > 0 && /\w/.test(before[at - 1])) return null;
  const query = before.slice(at + 1);
  // Names have at most a few words; a long run means the @ is old.
  if (query.length > 40 || /\n/.test(query) || /\s{2,}/.test(query)) return null;
  return { query, start: at };
}
