// Shared state for the MiraiStack sales desk, kept as one private JSON blob.
// Writes are optimistic: read with its ETag, apply the ops, write with ifMatch,
// and retry if someone else saved in between.
import { get, put, BlobPreconditionFailedError } from '@vercel/blob';
import { createHash, timingSafeEqual } from 'node:crypto';
import { readUsers, checkPassword } from './_users.js';

const PATH = 'desk/state.json';
const COLS = new Set(['leads', 'proposals', 'money', 'settings', 'events', 'content', 'goals', 'services', 'docs', 'payouts']);
const ID = /^[\w-]{1,80}$/;

const h = v => createHash('sha256').update(String(v)).digest();
const same = (a, b) => a.length === b.length && timingSafeEqual(a, b);

// Who is signing in, and with what role:
//  1. a personal desk login (name + password, scrypt-hashed in desk/users.json)
//  2. a personal password from TEAM_USERS (JSON of name -> sha256 hex)
//  3. the shared team password (setup key, admin)
// Roles: 'admin' sees everything; 'employee' sees their own and unassigned leads,
// their proposals and commission, never company money.
export async function whoIs(req) {
  const key = req.headers['x-team-key'] || '';
  if (!key) return { ok: false, user: null };
  let name = '';
  try { name = decodeURIComponent(req.headers['x-team-user'] || '').trim(); } catch { name = ''; }
  let users = {};
  try { users = (await readUsers()).users || {}; } catch { users = {}; }
  const found = Object.keys(users).find(n => n.toLowerCase() === name.toLowerCase());
  if (found) {
    const u = users[found];
    if (u.hash && u.active !== false && checkPassword(found, key, u.hash)) return { ok: true, user: found, role: u.role || 'employee', u };
  }
  const got = h(key);
  let env = {};
  try { env = JSON.parse(process.env.TEAM_USERS || '{}'); } catch { env = {}; }
  for (const [n, hex] of Object.entries(env)) {
    if (/^[0-9a-f]{64}$/i.test(String(hex)) && same(got, Buffer.from(hex, 'hex'))) {
      const u = users[n] || {};
      if (u.active === false) return { ok: false, user: null };
      return { ok: true, user: n, role: u.role || 'admin', u };
    }
  }
  const want = process.env.TEAM_PASSWORD || '';
  if (want && same(got, h(want))) return { ok: true, user: null, role: 'admin', u: {} };
  return { ok: false, user: null };
}

export function envNames() {
  try { return Object.keys(JSON.parse(process.env.TEAM_USERS || '{}')); } catch { return []; }
}

export async function teamNames() {
  let users = {};
  try { users = (await readUsers()).users || {}; } catch { users = {}; }
  const names = new Set(envNames());
  for (const [n, u] of Object.entries(users)) { if (u.active === false) names.delete(n); else if (u.hash || names.has(n)) names.add(n); }
  return [...names].sort();
}

export async function authorised(req) {
  return (await whoIs(req)).ok;
}

export async function readState(path = PATH) {
  const r = await get(path, { access: 'private', useCache: false });
  if (!r || r.statusCode === 404) return { state: { leads: {}, proposals: {} }, etag: null };
  const text = await new Response(r.stream).text();
  const raw = r.blob?.etag || r.headers?.get?.('etag') || null;
  const etag = raw ? raw.replace(/^W\//, '') : null;
  return { state: JSON.parse(text), etag };
}

export async function writeState(state, etag, path = PATH) {
  const opts = { access: 'private', contentType: 'application/json', cacheControlMaxAge: 60 };
  if (etag) opts.ifMatch = etag; else opts.allowOverwrite = false;
  return put(path, JSON.stringify(state), opts);
}

const clean = v => {
  if (v === null || typeof v === 'number' || typeof v === 'boolean') return v;
  if (typeof v === 'string') return v.slice(0, 20000);
  if (Array.isArray(v)) return v.slice(0, 200).map(clean);
  if (typeof v === 'object') return Object.fromEntries(Object.entries(v).slice(0, 80).map(([k, x]) => [String(k).slice(0, 60), clean(x)]));
  return null;
};

// History: one entry per change, kept server-side so it cannot be edited from the page.
const HMAX = 1500;
const short = v => {
  if (v === undefined || v === null || v === '') return '';
  if (typeof v === 'object') return null; // objects are summarised as a change, not shown
  return String(v).slice(0, 140);
};
const label = (col, doc, id) => (col === 'settings' && id === 'finance') ? 'Bank balance' : String(doc?.name || doc?.title || doc?.client || id).slice(0, 80);
const SKIP = new Set(['updatedAt', 'updatedBy', 'createdAt', 'createdBy']);

export function applyOps(state, ops, by) {
  const now = new Date().toISOString();
  const hist = Array.isArray(state.history) ? state.history : [];
  for (const op of ops) {
    if (!op || !COLS.has(op.col) || !ID.test(String(op.id || ''))) throw Object.assign(new Error('Bad operation'), { status: 400 });
    const col = (state[op.col] ||= {});
    if (op.del) {
      if (col[op.id]) hist.push({ t: now, by, col: op.col, id: op.id, name: label(op.col, col[op.id], op.id), act: 'deleted' });
      delete col[op.id]; continue;
    }
    const isNew = !col[op.id];
    const doc = (col[op.id] ||= { createdAt: now, createdBy: by });
    const ch = [];
    if (op.set && typeof op.set === 'object') {
      for (const [k, v] of Object.entries(op.set)) {
        if (k === 'id') continue;
        const nv = clean(v), pv = doc[k];
        if (!SKIP.has(k) && JSON.stringify(pv ?? null) !== JSON.stringify(nv ?? null)) {
          if (Array.isArray(nv) && (pv == null || Array.isArray(pv)) && nv.every(x => typeof x === 'string')) {
            const before = new Set(pv || []), after = new Set(nv);
            ch.push({ k, add: nv.filter(x => !before.has(x)).slice(0, 10), rem: [...before].filter(x => !after.has(x)).slice(0, 10) });
          } else {
            ch.push({ k, from: short(pv), to: short(nv) });
          }
        }
        doc[k] = nv;
      }
    }
    if (op.push && typeof op.push.field === 'string') {
      const f = op.push.field.slice(0, 40);
      const list = Array.isArray(doc[f]) ? doc[f] : (doc[f] ? [{ t: '', text: String(doc[f]) }] : []);
      const item = clean(op.push.item);
      list.push({ ...item, t: now, by });
      doc[f] = list.slice(-80);
      hist.push({ t: now, by, col: op.col, id: op.id, name: label(op.col, doc, op.id), act: 'noted', text: String(item?.text || '').slice(0, 200) });
    }
    if (isNew || ch.length) hist.push({ t: now, by, col: op.col, id: op.id, name: label(op.col, doc, op.id), act: isNew ? 'added' : 'changed', ch: ch.slice(0, 20) });
    doc.updatedAt = now; doc.updatedBy = by;
  }
  state.history = hist.slice(-HMAX);
  return state;
}

export async function mutate(ops, by, check) {
  for (let i = 0; i < 6; i++) {
    const { state, etag } = await readState();
    if (check) check(state);
    applyOps(state, ops, by);
    try { await writeState(state, etag); return state; }
    catch (e) {
      const clash = e instanceof BlobPreconditionFailedError || /precondition|already exists/i.test(e?.message || '');
      if (!clash) throw e;
      await new Promise(r => setTimeout(r, 120 * (i + 1) + Math.random() * 200));
    }
  }
  throw Object.assign(new Error('Too many people saving at once, try again'), { status: 409 });
}
