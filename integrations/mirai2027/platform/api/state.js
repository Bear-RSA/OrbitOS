import { whoIs, readState, teamNames } from './_store.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const who = whoIs(req);
  if (!who.ok) return res.status(401).json({ error: 'Wrong password' });
  try {
    const { state } = await readState();
    res.status(200).json({ state, me: who.user, team: teamNames() });
  } catch (e) {
    res.status(500).json({ error: 'Could not read the shared data' });
  }
}
