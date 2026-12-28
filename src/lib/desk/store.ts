import { paperLook, type PaperLook } from "./paper-look";
import { isDeskOrg } from "./access-client";
import { businessEmailsFrom, type BusinessEmails } from "./business-emails";
import { adminDb } from "@/lib/firebase/admin";
import { applyRules, applyTxnSet, cleanImport, cleanTxn, type BankBook, type BankChange, type BankImport, type BankTxn } from "./bank";
import { applyOps, DESK_ID, docKey, type DeskDoc, type DeskHistoryEntry, type DeskOp } from "./ops";
import { checkOps, isDeskAdmin, leadsBehind, type DeskWho } from "./roles";

/* ------------------------------------------------------------------ */
/*  Sales desk storage                                                 */
/*                                                                     */
/*  organizations/{orgId}/                                             */
/*    deskItems/{col:id}      one record: a lead, proposal, event...   */
/*    deskHistory/{auto}      one line of "who changed what"           */
/*    deskBankTxns/{txnId}    one imported bank transaction            */
/*    deskBank/meta           learned category rules and imports       */
/*    deskUsers/{uid}         access, commission, mailbox (people.ts)  */
/*                                                                     */
/*  Each record's body is stored as JSON text, not as Firestore        */
/*  fields: the desk keeps free-form shapes (lists inside lists, keys  */
/*  with dots) that Firestore maps cannot hold, and it always reads a  */
/*  record whole.                                                      */
/*                                                                     */
/*  None of these collections has a Firestore rule, so the catch-all   */
/*  denies every browser read and write; only these server functions, */
/*  on the Admin SDK, reach them.                                      */
/* ------------------------------------------------------------------ */

/** History lines the page is sent; older ones stay stored but unread. */
const HISTORY_SHOWN = 1500;

const org = (orgId: string) => adminDb.collection("organizations").doc(orgId);
const items = (orgId: string) => org(orgId).collection("deskItems");
const history = (orgId: string) => org(orgId).collection("deskHistory");
const txns = (orgId: string) => org(orgId).collection("deskBankTxns");
const bankMeta = (orgId: string) => org(orgId).collection("deskBank").doc("meta");

const parse = <T>(text: unknown, fallback: T): T => {
  if (typeof text !== "string") return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
};

export type DeskState = Record<string, Record<string, DeskDoc>> & { history?: DeskHistoryEntry[] };

/** Everything the desk page shows, in the shape the standalone desk's /api/state returned. */
export async function readDeskState(orgId: string): Promise<DeskState> {
  const [itemSnap, histSnap] = await Promise.all([
    items(orgId).get(),
    history(orgId).orderBy("t", "desc").limit(HISTORY_SHOWN).get(),
  ]);

  const state: DeskState = { leads: {}, proposals: {} };
  for (const d of itemSnap.docs) {
    const { col, id, json } = d.data();
    if (typeof col !== "string" || typeof id !== "string") continue;
    (state[col] ||= {})[id] = parse<DeskDoc>(json, {});
  }
  state.history = histSnap.docs.map((d) => parse<DeskHistoryEntry | null>(d.data().json, null)).filter(Boolean).reverse() as DeskHistoryEntry[];
  return state;
}

/** Just the records of the named collections, for figures that need no history. */
export async function readDeskCollections(orgId: string, cols: string[]): Promise<Record<string, DeskDoc[]>> {
  const out: Record<string, DeskDoc[]> = Object.fromEntries(cols.map((c) => [c, []]));
  const snap = await items(orgId).where("col", "in", cols).get();
  for (const d of snap.docs) {
    const { col, id, json } = d.data();
    if (typeof col === "string" && out[col]) out[col].push({ ...parse<DeskDoc>(json, {}), id });
  }
  return out;
}

/** One record of any collection, or null. */
export async function readDeskItem(orgId: string, col: string, id: string): Promise<DeskDoc | null> {
  const snap = await items(orgId).doc(docKey(col, id)).get();
  return snap.exists ? parse<DeskDoc | null>(snap.data()?.json, null) : null;
}

/** One lead, for the public concept website. */
export async function readDeskLead(orgId: string, id: string): Promise<DeskDoc | null> {
  const snap = await items(orgId).doc(docKey("leads", id)).get();
  return snap.exists ? parse<DeskDoc | null>(snap.data()?.json, null) : null;
}

/** The proposal saved last for a lead: its prices show on the lead's public page. */
export async function readLatestProposal(orgId: string, leadId: string): Promise<DeskDoc | null> {
  const { proposals } = await readDeskCollections(orgId, ["proposals"]);
  const latestFirst = proposals
    .filter((p) => p.lead === leadId)
    .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
  return latestFirst[0] ?? null;
}

/** What one save changed: each record as it now stands (null when deleted), and the new history lines. */
export type DeskChanges = { changed: { col: string; id: string; doc: DeskDoc | null }[]; history: DeskHistoryEntry[] };

/**
 * Applies the page's operations in one transaction and records the history
 * lines. Nothing is saved if any of them is more than `who` may change.
 * Returns what changed, so a save can answer with that instead of the whole desk.
 */
export async function mutateDesk(orgId: string, ops: DeskOp[], by: string, who: DeskWho): Promise<DeskChanges> {
  const keys = [...new Set(ops.map((op) => docKey(op.col, op.id)))];
  const refs = keys.map((k) => items(orgId).doc(k));

  return adminDb.runTransaction(async (tx) => {
    const snaps = await tx.getAll(...refs);
    const docs = new Map<string, DeskDoc | null>();
    snaps.forEach((s, i) => docs.set(keys[i], s.exists ? parse<DeskDoc>(s.data()?.json, {}) : null));

    if (!isDeskAdmin(who)) {
      const ids = leadsBehind(docs, ops).filter((id) => DESK_ID.test(id));
      const leads = new Map<string, DeskDoc | null>();
      if (ids.length) {
        const found = await tx.getAll(...ids.map((id) => items(orgId).doc(docKey("leads", id))));
        found.forEach((s, i) => leads.set(ids[i], s.exists ? parse<DeskDoc>(s.data()?.json, {}) : null));
      }
      checkOps(docs, leads, ops, who);
    }

    const now = new Date().toISOString();
    const lines = applyOps(docs, ops, by, now);

    keys.forEach((k, i) => {
      const doc = docs.get(k);
      if (!doc) {
        tx.delete(refs[i]);
        return;
      }
      const sep = k.indexOf(":");
      tx.set(refs[i], { col: k.slice(0, sep), id: k.slice(sep + 1), json: JSON.stringify(doc), updatedAt: now });
    });
    for (const line of lines) tx.set(history(orgId).doc(), { t: line.t, json: JSON.stringify(line) });

    const changed = keys.map((k) => {
      const sep = k.indexOf(":");
      return { col: k.slice(0, sep), id: k.slice(sep + 1), doc: docs.get(k) ?? null };
    });
    return { changed, history: lines };
  });
}

/* ------------------------------------------------------------------ */
/*  Bank                                                               */
/* ------------------------------------------------------------------ */

export async function readBank(orgId: string): Promise<BankBook> {
  const [txnSnap, meta] = await Promise.all([txns(orgId).get(), bankMeta(orgId).get()]);
  const book: BankBook = {
    txns: {},
    rules: parse<Record<string, string>>(meta.data()?.rules, {}),
    imports: parse<Record<string, BankImport>>(meta.data()?.imports, {}),
  };
  for (const d of txnSnap.docs) {
    const t = parse<BankTxn | null>(d.data().json, null);
    if (t) book.txns[d.id] = t;
  }
  return book;
}

/** Firestore takes at most 500 writes in a batch. */
async function commitInChunks(writes: Array<(b: FirebaseFirestore.WriteBatch) => void>) {
  for (let i = 0; i < writes.length; i += 450) {
    const batch = adminDb.batch();
    writes.slice(i, i + 450).forEach((w) => w(batch));
    await batch.commit();
  }
}

export async function changeBank(orgId: string, body: BankChange, by: string): Promise<BankBook> {
  const now = new Date().toISOString();
  const writes: Array<(b: FirebaseFirestore.WriteBatch) => void> = [];
  const put = (t: BankTxn) => writes.push((b) => b.set(txns(orgId).doc(t.id), { imp: t.imp, json: JSON.stringify(t) }));

  // New transactions: a repeat of one already imported is skipped, not overwritten.
  const added = new Map<string, BankTxn>();
  const adds = (Array.isArray(body.add) ? body.add : []).slice(0, 3000).map((t) => cleanTxn(t, by, now)).filter((t): t is BankTxn => !!t);
  if (adds.length) {
    const existing = new Set<string>();
    for (let i = 0; i < adds.length; i += 300) {
      const snaps = await adminDb.getAll(...adds.slice(i, i + 300).map((t) => txns(orgId).doc(t.id)));
      snaps.forEach((s) => s.exists && existing.add(s.id));
    }
    for (const t of adds) {
      if (existing.has(t.id) || added.has(t.id)) continue;
      added.set(t.id, t);
      put(t);
    }
  }

  const all = (Array.isArray(body.set) ? body.set : [])
    .slice(0, 3000)
    .filter((s): s is Record<string, unknown> => !!s && typeof s === "object" && typeof (s as { id?: unknown }).id === "string");
  // A change to a transaction added in this same request lands on the pending
  // copy: `put` serialises at commit time, so the edit goes out with it.
  for (const s of all) {
    const pending = added.get(String(s.id));
    if (pending) applyTxnSet(pending, s, by, now);
  }
  const sets = all.filter((s) => !added.has(String(s.id)));
  for (let i = 0; i < sets.length; i += 300) {
    const chunk = sets.slice(i, i + 300);
    const snaps = await adminDb.getAll(...chunk.map((s) => txns(orgId).doc(String(s.id))));
    snaps.forEach((snap, j) => {
      const t = snap.exists ? parse<BankTxn | null>(snap.data()?.json, null) : null;
      if (!t) return;
      applyTxnSet(t, chunk[j], by, now);
      put(t);
    });
  }

  for (const id of (Array.isArray(body.del) ? body.del : []).slice(0, 5000)) {
    if (typeof id === "string" && id && !id.includes("/")) writes.push((b) => b.delete(txns(orgId).doc(id)));
  }

  const touchesMeta = (body.rules && typeof body.rules === "object") || body.import || body.undoImport;
  if (touchesMeta) {
    const meta = await bankMeta(orgId).get();
    const rules = parse<Record<string, string>>(meta.data()?.rules, {});
    const imports = parse<Record<string, BankImport>>(meta.data()?.imports, {});

    if (body.rules && typeof body.rules === "object") applyRules(rules, body.rules);
    if (body.import && typeof body.import === "object") {
      const imp = cleanImport(body.import, by, now);
      if (imp) imports[imp.id] = imp;
    }
    if (typeof body.undoImport === "string" && imports[body.undoImport]) {
      const undone = await txns(orgId).where("imp", "==", body.undoImport).get();
      undone.docs.forEach((d) => writes.push((b) => b.delete(d.ref)));
      delete imports[body.undoImport];
    }
    writes.push((b) => b.set(bankMeta(orgId), { rules: JSON.stringify(rules), imports: JSON.stringify(imports) }));
  }

  await commitInChunks(writes);
  return readBank(orgId);
}

/** The workspace's branding for its papers: settings/brand and settings/logo. */
/**
 * The name a workspace's mail goes out under ("Thandi | <this>"): MiraiStack
 * for the home desk, otherwise the workspace's own name, or "" when it has none.
 */
/** The workspace's accounts and outreach addresses in force (lib/desk/business-emails). */
export async function readBusinessEmails(orgId: string): Promise<BusinessEmails> {
  const [emails, invoicing] = await Promise.all([readDeskItem(orgId, "settings", "emails"), readDeskItem(orgId, "settings", "invoicing")]);
  return businessEmailsFrom(emails, invoicing, isDeskOrg(orgId));
}

export async function readSenderCompany(orgId: string): Promise<string> {
  if (isDeskOrg(orgId)) return "MiraiStack";
  const snap = await adminDb.collection("organizations").doc(orgId).get();
  return String(snap.data()?.name ?? "").replace(/[\r\n|]+/g, " ").trim().slice(0, 80);
}

export async function readPaperLook(orgId: string): Promise<PaperLook> {
  const [brand, logo] = await Promise.all([readDeskItem(orgId, "settings", "brand"), readDeskItem(orgId, "settings", "logo")]);
  return paperLook(brand, logo, isDeskOrg(orgId));
}

/**
 * Saves or removes the logo the papers carry. Kept out of the page's patches:
 * a logo is far longer than any text field a patch may hold.
 */
export async function saveDeskLogo(orgId: string, logo: string, by: string): Promise<void> {
  const now = new Date().toISOString();
  const ref = items(orgId).doc(docKey("settings", "logo"));
  const line: DeskHistoryEntry = { t: now, by, col: "settings", id: "logo", name: "Logo", act: logo ? "changed" : "deleted" };
  const batch = adminDb.batch();
  if (logo) batch.set(ref, { col: "settings", id: "logo", json: JSON.stringify({ name: "Logo", logo, updatedAt: now, updatedBy: by }), updatedAt: now });
  else batch.delete(ref);
  batch.set(history(orgId).doc(), { t: now, json: JSON.stringify(line) });
  await batch.commit();
}
