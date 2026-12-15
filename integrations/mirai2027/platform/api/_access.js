// What each role may read and change. Enforced here, on the server: the page
// only hides what the server already withholds.
const MONEY_COLS = new Set(['money', 'goals', 'settings', 'payouts']);
const EMP_WRITE = new Set(['leads', 'proposals', 'events', 'content']);

export const isAdmin = who => who.role !== 'employee';
const mine = (l, user) => !l?.owner || l.owner === user;
// Tenders are admin-only: employees never see or touch them.
const tender = l => l?.kind === 'tender';

// The slice of the shared state one person is allowed to see.
export function viewFor(state, who) {
  if (isAdmin(who)) return state;
  const u = who.user;
  const leads = {}, props = {}, payouts = {};
  for (const [id, l] of Object.entries(state.leads || {})) if (!tender(l) && mine(l, u)) leads[id] = l;
  for (const [id, p] of Object.entries(state.proposals || {})) if (p.by === u || (p.lead && leads[p.lead])) props[id] = p;
  for (const [id, p] of Object.entries(state.payouts || {})) if (p.rep === u) payouts[id] = p;
  const history = (state.history || []).filter(h => !MONEY_COLS.has(h.col) &&
    (h.by === u || (h.col === 'leads' && leads[h.id]) || (h.col === 'proposals' && props[h.id]) || h.col === 'events' || h.col === 'content'));
  return {
    leads, proposals: props, payouts,
    events: state.events || {}, content: state.content || {}, services: state.services || {}, docs: state.docs || {},
    settings: { pricing: state.settings?.pricing },
    history
  };
}

const deny = msg => Object.assign(new Error(msg), { status: 403 });

// Throws when an employee's change reaches past what they may edit.
export function checkOps(state, ops, who) {
  if (isAdmin(who)) return;
  const u = who.user;
  for (const op of ops) {
    if (!EMP_WRITE.has(op?.col)) throw deny('Only an admin can change ' + (op?.col === 'payouts' ? 'commission payouts' : op?.col === 'settings' ? 'settings' : 'company money'));
    const cur = state[op.col]?.[op.id];
    if (op.col === 'leads') {
      if (op.del) throw deny('Only an admin can delete a lead');
      if (tender(cur) || op.set?.kind === 'tender') throw deny('Tenders are for admins only');
      if (cur && !mine(cur, u)) throw deny('That lead belongs to ' + cur.owner);
      const o = op.set?.owner;
      if (o !== undefined && o !== '' && o !== null && o !== u) throw deny('Only an admin can give a lead to someone else');
    }
    if (op.col === 'proposals' && cur) {
      const lead = state.leads?.[cur.lead];
      if (cur.by !== u && !(lead && mine(lead, u))) throw deny('That proposal belongs to someone else');
    }
  }
}
