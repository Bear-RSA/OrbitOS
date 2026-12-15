// Team members, roles, commission rates and each person's own phone and mail
// settings. Admins manage the team; everyone manages their own profile.
import { whoIs, envNames } from './_store.js';
import { readUsers, writeUsers, hashPassword, seal, publicUser } from './_users.js';

const NAME = /^[\p{L}\p{N} .'-]{2,40}$/u;
const HOSTS = new Set(['smtppro.zoho.com', 'smtp.zoho.com', 'smtppro.zoho.eu', 'smtp.zoho.eu', 'smtppro.zoho.in', 'smtp.zoho.in', 'smtppro.zoho.com.au', 'smtp.zoho.com.au']);
const num = (v, max) => Math.max(0, Math.min(max, +v || 0));
const txt = (v, n) => String(v ?? '').trim().slice(0, n);

async function payload(who) {
  const data = await readUsers(true);
  const all = { ...Object.fromEntries(envNames().map(n => [n, { env: true }])), ...data.users };
  for (const n of envNames()) all[n] = { ...all[n], env: true };
  const admin = who.role !== 'employee';
  const users = Object.entries(all)
    .filter(([n, u]) => admin || (u.active !== false && n !== '__'))
    .map(([n, u]) => (admin || n === who.user) ? publicUser(n, u, true) : { name: n, role: u.role || (u.env ? 'admin' : 'employee'), active: u.active !== false })
    .map(u => ({ ...u, role: u.role || 'admin' }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const phone = { provider: data.phone?.provider || '', ready: !!(data.phone?.key && data.phone?.secret) };
  if (admin) phone.key = data.phone?.key ? data.phone.key.slice(0, 4) + '…' : '';
  return { users, phone, me: who.user, role: who.role };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const who = await whoIs(req);
  if (!who.ok) return res.status(401).json({ error: 'Wrong password' });
  const admin = who.role !== 'employee';
  try {
    if (req.method === 'GET') return res.status(200).json(await payload(who));
    if (req.method !== 'POST') return res.status(405).json({ error: 'GET or POST' });
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const data = await readUsers(true);
    data.users ||= {};
    const env = new Set(envNames());

    if (b.action === 'save' || b.action === 'remove') {
      if (!admin) return res.status(403).json({ error: 'Only an admin can manage the team' });
      const name = txt(b.name, 40);
      if (!NAME.test(name)) return res.status(400).json({ error: 'Use a name of 2 to 40 letters' });
      const key = Object.keys(data.users).find(n => n.toLowerCase() === name.toLowerCase()) || name;
      const u = data.users[key] || {};
      const isNew = !data.users[key] && !env.has(key);
      if (key === who.user && (b.action === 'remove' || (b.role && b.role !== 'admin') || b.active === false)) return res.status(400).json({ error: 'You cannot remove your own admin access' });
      if (b.action === 'remove') { u.active = false; }
      else {
        if (isNew && !b.password) return res.status(400).json({ error: 'Set a password for a new team member' });
        if (b.password && String(b.password).length < 8) return res.status(400).json({ error: 'Use a password of at least 8 characters' });
        // Only the fields sent change, so a one-field edit never resets the rest.
        const has = k => b[k] !== undefined || !data.users[key];
        if (has('role')) u.role = b.role === 'employee' ? 'employee' : 'admin';
        if (has('rate')) u.rate = num(b.rate, 100);
        if (has('flat')) u.flat = num(b.flat, 1e6);
        if (has('ext')) u.ext = txt(b.ext, 20);
        if (has('phone')) u.phone = txt(b.phone, 30);
        if (has('email')) u.email = txt(b.email, 120);
        if (has('title')) u.title = txt(b.title, 60);
        if (has('active')) u.active = b.active !== false;
        if (b.password) u.hash = hashPassword(b.password);
      }
      data.users[key] = u;
      await writeUsers(data);
      return res.status(200).json(await payload(who));
    }

    if (b.action === 'profile' || b.action === 'password') {
      if (!who.user) return res.status(400).json({ error: 'Sign in with your own name and password to change your profile' });
      const u = data.users[who.user] || {};
      if (b.action === 'password') {
        if (String(b.password || '').length < 8) return res.status(400).json({ error: 'Use a password of at least 8 characters' });
        u.hash = hashPassword(b.password);
      } else {
        if (b.phone !== undefined) u.phone = txt(b.phone, 30);
        if (b.ext !== undefined) u.ext = txt(b.ext, 20);
        if (b.mailUser !== undefined || b.mailPass || b.mailHost) {
          const host = HOSTS.has(b.mailHost) ? b.mailHost : (u.mail?.host || 'smtppro.zoho.com');
          const user = b.mailUser !== undefined ? txt(b.mailUser, 120) : (u.mail?.user || '');
          if (user && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user)) return res.status(400).json({ error: 'Enter your full Zoho email address' });
          u.mail = { host, user, pass: b.mailPass ? seal(String(b.mailPass).slice(0, 200)) : (user ? (u.mail?.pass || '') : '') };
        }
      }
      if (!u.role && !env.has(who.user)) u.role = 'employee';
      data.users[who.user] = u;
      await writeUsers(data);
      return res.status(200).json(await payload(who));
    }

    if (b.action === 'phone') {
      if (!admin) return res.status(403).json({ error: 'Only an admin can connect the phone provider' });
      if (b.clear) data.phone = {};
      else {
        const key = txt(b.key, 80), secret = txt(b.secret, 120);
        if (!key || !secret) return res.status(400).json({ error: 'Paste both the API key and the secret from Zadarma' });
        data.phone = { provider: 'zadarma', key, secret: seal(secret) };
      }
      await writeUsers(data);
      return res.status(200).json(await payload(who));
    }
    res.status(400).json({ error: 'Unknown action' });
  } catch (e) {
    res.status(500).json({ error: 'Could not save the team settings' });
  }
}
