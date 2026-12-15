import { DESK_ID } from "./ops";

/* ------------------------------------------------------------------ */
/*  Bank statement books                                               */
/*                                                                     */
/*  Imported transactions, the category rules the desk learns, and a   */
/*  record of each import so one can be undone. Same shape and limits  */
/*  as the standalone desk (platform/api/bank.js).                     */
/* ------------------------------------------------------------------ */

export interface BankTxn {
  id: string;
  date: string;
  desc: string;
  amt: number;
  bal: number | null;
  cat: string;
  auto: boolean;
  do: boolean;
  who: string | null;
  imp: string;
  note: string | null;
  by: string;
  at: string;
}

export interface BankImport {
  id: string;
  file: string;
  bank: string;
  from: string;
  to: string;
  count: number;
  by: string;
  at: string;
}

export interface BankBook {
  txns: Record<string, BankTxn>;
  rules: Record<string, string>;
  imports: Record<string, BankImport>;
}

export interface BankChange {
  add?: unknown[];
  set?: unknown[];
  del?: unknown[];
  rules?: Record<string, unknown>;
  import?: Record<string, unknown>;
  undoImport?: string;
}

const DATE = /^\d{4}-\d\d-\d\d$/;
export const str = (v: unknown, n = 300) => (v == null ? "" : String(v).slice(0, n));
export const num = (v: unknown) => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 100) / 100 : 0);

export function cleanTxn(raw: unknown, by: string, now: string): BankTxn | null {
  const t = raw as Record<string, unknown> | null;
  if (!t || !DESK_ID.test(String(t.id || "")) || !DATE.test(String(t.date || ""))) return null;
  return {
    id: String(t.id),
    date: String(t.date),
    desc: str(t.desc, 200),
    amt: num(t.amt),
    bal: t.bal == null || t.bal === "" ? null : num(t.bal),
    cat: str(t.cat, 60),
    auto: !!t.auto,
    do: !!t.do,
    who: str(t.who, 80) || null,
    imp: str(t.imp, 80),
    note: str(t.note, 300) || null,
    by,
    at: now,
  };
}

/** Applies a field update from the page to one stored transaction, in place. */
export function applyTxnSet(t: BankTxn, s: Record<string, unknown>, by: string, now: string): void {
  if ("cat" in s) {
    t.cat = str(s.cat, 60);
    t.auto = !!s.auto;
  }
  if ("who" in s) t.who = str(s.who, 80) || null;
  if ("note" in s) t.note = str(s.note, 300) || null;
  if ("amt" in s) t.amt = num(s.amt);
  t.by = by;
  t.at = now;
}

/** Folds rule changes into `rules`: a value sets the rule, an empty one removes it. */
export function applyRules(rules: Record<string, string>, change: Record<string, unknown>): void {
  for (const [k, v] of Object.entries(change).slice(0, 200)) {
    const key = str(k, 80).toUpperCase();
    if (!key) continue;
    if (v) rules[key] = str(v, 60);
    else delete rules[key];
  }
}

export function cleanImport(m: Record<string, unknown>, by: string, now: string): BankImport | null {
  if (!DESK_ID.test(String(m.id || ""))) return null;
  return {
    id: String(m.id),
    file: str(m.file, 120),
    bank: str(m.bank, 40),
    from: str(m.from, 10),
    to: str(m.to, 10),
    count: num(m.count),
    by,
    at: now,
  };
}
