/* ------------------------------------------------------------------ */
/*  Sales desk changes                                                 */
/*                                                                     */
/*  Every edit the desk makes arrives as a list of operations on its   */
/*  records: set some fields, append a note, or delete. This applies   */
/*  them and writes the history line that says who changed what.       */
/*                                                                     */
/*  Ported unchanged in behaviour from the standalone desk             */
/*  (Mirai2027 platform/api/_store.js) so the page needs no changes.   */
/*  Pure: no Firestore here, so it can be tested on its own.           */
/* ------------------------------------------------------------------ */

export const DESK_COLLECTIONS = [
  "leads",
  "proposals",
  "money",
  "settings",
  "events",
  "content",
  "goals",
  "services",
  "docs",
  "payouts",
  "invoices",
  "salaries",
  "payslips",
  "receipts",
] as const;

export type DeskCollection = (typeof DESK_COLLECTIONS)[number];

const COLS = new Set<string>(DESK_COLLECTIONS);
export const DESK_ID = /^[\w-]{1,80}$/;

export type DeskDoc = Record<string, unknown>;

export interface DeskOp {
  col: string;
  id: string;
  del?: boolean;
  set?: Record<string, unknown>;
  push?: { field: string; item: unknown };
}

export interface DeskChange {
  k: string;
  from?: string | null;
  to?: string | null;
  add?: string[];
  rem?: string[];
}

export interface DeskHistoryEntry {
  t: string;
  by: string;
  col: string;
  id: string;
  name: string;
  act: "added" | "changed" | "deleted" | "noted";
  ch?: DeskChange[];
  text?: string;
}

export class DeskOpError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/** Bounds every value the browser sends: long strings cut, long lists and objects trimmed. */
export function clean(v: unknown): unknown {
  if (v === null || typeof v === "number" || typeof v === "boolean") return v;
  if (typeof v === "string") return v.slice(0, 20000);
  if (Array.isArray(v)) return v.slice(0, 200).map(clean);
  if (typeof v === "object") {
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>)
        .slice(0, 80)
        .map(([k, x]) => [String(k).slice(0, 60), clean(x)])
    );
  }
  return null;
}

function short(v: unknown): string | null {
  if (v === undefined || v === null || v === "") return "";
  if (typeof v === "object") return null; // objects are summarised as a change, not shown
  return String(v).slice(0, 140);
}

function label(col: string, doc: DeskDoc | undefined, id: string): string {
  if (col === "settings" && id === "finance") return "Bank balance";
  return String(doc?.name || doc?.title || doc?.client || id).slice(0, 80);
}

const SKIP = new Set(["updatedAt", "updatedBy", "createdAt", "createdBy"]);

export const docKey = (col: string, id: string) => `${col}:${id}`;

/** Rejects anything that is not a well-formed operation on a known collection. */
export function validateOps(ops: unknown): DeskOp[] {
  if (!Array.isArray(ops) || ops.length < 1 || ops.length > 50) {
    throw new DeskOpError("Send 1 to 50 changes");
  }
  for (const op of ops) {
    if (!op || typeof op !== "object") throw new DeskOpError("Bad operation");
    const { col, id } = op as DeskOp;
    if (!COLS.has(String(col)) || !DESK_ID.test(String(id ?? ""))) throw new DeskOpError("Bad operation");
  }
  return ops as DeskOp[];
}

/**
 * Applies `ops` to `docs` in place. `docs` maps `col:id` to the record as it
 * stands, or null when there is none. Returns the history lines to record.
 */
export function applyOps(
  docs: Map<string, DeskDoc | null>,
  ops: DeskOp[],
  by: string,
  now: string = new Date().toISOString()
): DeskHistoryEntry[] {
  const hist: DeskHistoryEntry[] = [];

  for (const op of ops) {
    const key = docKey(op.col, op.id);

    if (op.del) {
      const existing = docs.get(key);
      if (existing) hist.push({ t: now, by, col: op.col, id: op.id, name: label(op.col, existing, op.id), act: "deleted" });
      docs.set(key, null);
      continue;
    }

    const isNew = !docs.get(key);
    const doc: DeskDoc = docs.get(key) ?? { createdAt: now, createdBy: by };
    docs.set(key, doc);
    const ch: DeskChange[] = [];

    if (op.set && typeof op.set === "object") {
      for (const [k, v] of Object.entries(op.set)) {
        if (k === "id") continue;
        const nv = clean(v);
        const pv = doc[k];
        if (!SKIP.has(k) && JSON.stringify(pv ?? null) !== JSON.stringify(nv ?? null)) {
          if (Array.isArray(nv) && (pv == null || Array.isArray(pv)) && nv.every((x) => typeof x === "string")) {
            const before = new Set((pv as unknown[] | undefined) || []);
            const after = new Set(nv);
            ch.push({
              k,
              add: (nv as string[]).filter((x) => !before.has(x)).slice(0, 10),
              rem: ([...before] as string[]).filter((x) => !after.has(x)).slice(0, 10),
            });
          } else {
            ch.push({ k, from: short(pv), to: short(nv) });
          }
        }
        doc[k] = nv;
      }
    }

    if (op.push && typeof op.push.field === "string") {
      const f = op.push.field.slice(0, 40);
      const prev = doc[f];
      const list: unknown[] = Array.isArray(prev) ? prev : prev ? [{ t: "", text: String(prev) }] : [];
      const item = clean(op.push.item);
      const itemObj = item && typeof item === "object" && !Array.isArray(item) ? (item as Record<string, unknown>) : {};
      list.push({ ...itemObj, t: now, by });
      doc[f] = list.slice(-80);
      hist.push({
        t: now,
        by,
        col: op.col,
        id: op.id,
        name: label(op.col, doc, op.id),
        act: "noted",
        text: String(itemObj.text || "").slice(0, 200),
      });
    }

    if (isNew || ch.length) {
      hist.push({
        t: now,
        by,
        col: op.col,
        id: op.id,
        name: label(op.col, doc, op.id),
        act: isNew ? "added" : "changed",
        ch: ch.slice(0, 20),
      });
    }
    doc.updatedAt = now;
    doc.updatedBy = by;
  }

  return hist;
}
