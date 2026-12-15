import { whoIs, mutate } from './_store.js';
import { viewFor, checkOps } from './_access.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const who = await whoIs(req);
  if (!who.ok) return res.status(401).json({ error: 'Wrong password' });
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const ops = Array.isArray(body.ops) ? body.ops : [];
  if (!ops.length || ops.length > 50) return res.status(400).json({ error: 'Send 1 to 50 changes' });
  // A personal password always records changes under that person's own name.
  const by = who.user || String(body.by || 'Someone').trim().slice(0, 40) || 'Someone';
  try {
    const state = await mutate(ops, by, s => checkOps(s, ops, who));
    res.status(200).json({ state: viewFor(state, who), me: who.user, role: who.role });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Could not save' });
  }
}
