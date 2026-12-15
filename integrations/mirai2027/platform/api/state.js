import { whoIs, readState, teamNames } from './_store.js';
import { viewFor } from './_access.js';
import { publicUser, readUsers } from './_users.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const who = await whoIs(req);
  if (!who.ok) return res.status(401).json({ error: 'Wrong password' });
  try {
    const { state } = await readState();
    const u = await readUsers().catch(() => ({}));
    res.status(200).json({ state: viewFor(state, who), me: who.user, role: who.role, profile: { ...publicUser(who.user || '', who.u || {}, true), phoneReady: !!(u.phone?.key && u.phone?.secret) }, team: await teamNames() });
  } catch (e) {
    res.status(500).json({ error: 'Could not read the shared data' });
  }
}
