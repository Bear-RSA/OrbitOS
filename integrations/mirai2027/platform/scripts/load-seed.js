// One-off: load data/seed.json into the shared blob, adding only leads that are missing.
// Needs BLOB_READ_WRITE_TOKEN (from `vercel env pull`). Usage: node scripts/load-seed.js
import fs from 'node:fs';
import { readState, writeState } from '../api/_store.js';

const seed = JSON.parse(fs.readFileSync(new URL('../data/seed.json', import.meta.url), 'utf8'));
const { state, etag } = await readState();
state.leads ||= {}; state.proposals ||= {};
let added = 0;
const now = new Date().toISOString();
for (const { id, ...doc } of seed) {
  if (state.leads[id]) continue;
  if (!Array.isArray(doc.log)) doc.log = doc.log ? [{ t: '', text: String(doc.log) }] : [];
  state.leads[id] = { ...doc, createdAt: now, createdBy: 'Import' };
  added++;
}
await writeState(state, etag);
console.log(`added ${added}, total ${Object.keys(state.leads).length} leads`);
