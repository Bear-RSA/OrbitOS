// Bank statement books: imported transactions, learned category rules and
// import records, kept in their own private blob so the main state stays small.
import { whoIs, readState, writeState } from './_store.js';
import { BlobPreconditionFailedError } from '@vercel/blob';

const PATH = 'desk/bank.json';
const ID = /^[\w-]{1,80}$/;
const str = (v, n = 300) => (v == null ? '' : String(v).slice(0, n));
const num = v => (Number.isFinite(+v) ? Math.round(+v * 100) / 100 : 0);
const DATE = /^\d{4}-\d\d-\d\d$/;

function cleanTxn(t, by, now) {
  if (!t || !ID.test(String(t.id || '')) || !DATE.test(String(t.date || ''))) return null;
  return {
    id: t.id, date: t.date, desc: str(t.desc, 200), amt: num(t.amt),
    bal: t.bal == null || t.bal === '' ? null : num(t.bal),
    cat: str(t.cat, 60), auto: !!t.auto, do: !!t.do, who: str(t.who, 80) || null,
    imp: str(t.imp, 80), note: str(t.note, 300) || null, by, at: now,
  };
}

async function change(body, by) {
  const now = new Date().toISOString();
  for (let i = 0; i < 6; i++) {
    const { state, etag } = await readState(PATH);
    const b = { txns: state.txns || {}, rules: state.rules || {}, imports: state.imports || {} };
    for (const t of (Array.isArray(body.add) ? body.add : []).slice(0, 3000)) {
      const c = cleanTxn(t, by, now);
      if (c && !b.txns[c.id]) b.txns[c.id] = c;
    }
    for (const s of (Array.isArray(body.set) ? body.set : []).slice(0, 3000)) {
      const t = b.txns[s?.id];
      if (!t) continue;
      if ('cat' in s) { t.cat = str(s.cat, 60); t.auto = !!s.auto; }
      if ('who' in s) t.who = str(s.who, 80) || null;
      if ('note' in s) t.note = str(s.note, 300) || null;
      if ('amt' in s) t.amt = num(s.amt);
      t.by = by; t.at = now;
    }
    for (const id of (Array.isArray(body.del) ? body.del : []).slice(0, 5000)) delete b.txns[id];
    if (body.rules && typeof body.rules === 'object') {
      for (const [k, v] of Object.entries(body.rules).slice(0, 200)) {
        const key = str(k, 80).toUpperCase();
        if (!key) continue;
        if (v) b.rules[key] = str(v, 60); else delete b.rules[key];
      }
    }
    if (body.import && ID.test(String(body.import.id || ''))) {
      const m = body.import;
      b.imports[m.id] = { id: m.id, file: str(m.file, 120), bank: str(m.bank, 40), from: str(m.from, 10), to: str(m.to, 10), count: num(m.count), by, at: now };
    }
    if (body.undoImport && b.imports[body.undoImport]) {
      for (const [id, t] of Object.entries(b.txns)) if (t.imp === body.undoImport) delete b.txns[id];
      delete b.imports[body.undoImport];
    }
    try { await writeState(b, etag, PATH); return b; }
    catch (e) {
      const clash = e instanceof BlobPreconditionFailedError || /precondition|already exists/i.test(e?.message || '');
      if (!clash) throw e;
      await new Promise(r => setTimeout(r, 120 * (i + 1) + Math.random() * 200));
    }
  }
  throw Object.assign(new Error('Too many people saving at once, try again'), { status: 409 });
}

export const config = { maxDuration: 30 };

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const who = await whoIs(req);
  if (!who.ok) return res.status(401).json({ error: 'Wrong password' });
  if (who.role === 'employee') return res.status(403).json({ error: 'Only an admin can see the bank data' });
  try {
    if (req.method === 'GET') {
      const { state } = await readState(PATH);
      return res.status(200).json({ bank: { txns: state.txns || {}, rules: state.rules || {}, imports: state.imports || {} } });
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'GET or POST' });
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const by = who.user || String(body.by || 'Someone').trim().slice(0, 40) || 'Someone';
    const bank = await change(body, by);
    res.status(200).json({ bank });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Could not save the bank data' });
  }
}
