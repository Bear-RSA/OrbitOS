/* ------------------------------------------------------------------ */
/*  Call chat — pure helpers                                           */
/* ------------------------------------------------------------------ */

/** Group thread names are capped by `createGroupSchema`; stay well inside it. */
const MAX_NAME = 60;

/**
 * What a call's own group thread is called in the rail.
 *
 * First names, so "Call · Thandi, Sam, Priya" fits; past three it counts
 * the rest, the way the call banner does.
 */
export function callChatName(names: string[]): string {
  const first = names.map((n) => n.trim().split(/\s+/)[0]).filter(Boolean);
  const shown = first.slice(0, 3).join(", ");
  const rest = first.length - 3;
  const label = `Call · ${shown}${rest > 0 ? ` +${rest}` : ""}`;
  return label.length > MAX_NAME ? `${label.slice(0, MAX_NAME - 1)}…` : label;
}
