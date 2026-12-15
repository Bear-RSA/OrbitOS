// Team members, roles and private integration settings, kept in their own
// private blob so passwords and mail/phone credentials never reach the page.
//   desk/users.json = { users: { [name]: { role, rate, flat, ext, phone, active,
//                                          hash, mail:{host,user,pass} } },
//                       phone: { provider, key, secret } }
// Passwords are scrypt-hashed; mail passwords and the phone API secret are
// encrypted with AES-256-GCM using a key derived from a server secret.
import { get, put } from '@vercel/blob';
import { scryptSync, randomBytes, timingSafeEqual, createHash, createCipheriv, createDecipheriv } from 'node:crypto';

const PATH = 'desk/users.json';
let cache = null, cacheAt = 0;

export async function readUsers(force) {
  if (!force && cache && Date.now() - cacheAt < 30000) return cache;
  const r = await get(PATH, { access: 'private', useCache: false }).catch(() => null);
  let data = { users: {}, phone: {} };
  if (r && r.statusCode !== 404 && r.stream) {
    try { data = { users: {}, phone: {}, ...JSON.parse(await new Response(r.stream).text()) }; } catch { /* keep empty */ }
  }
  cache = data; cacheAt = Date.now();
  return data;
}

export async function writeUsers(data) {
  await put(PATH, JSON.stringify(data), { access: 'private', contentType: 'application/json', allowOverwrite: true, cacheControlMaxAge: 60 });
  cache = data; cacheAt = Date.now();
}

export function hashPassword(pw) {
  const salt = randomBytes(16);
  return 'scrypt$' + salt.toString('hex') + '$' + scryptSync(String(pw), salt, 32).toString('hex');
}

const ok = new Map(); // name|sha256(key) -> hash it was verified against
export function checkPassword(name, pw, stored) {
  if (!stored || !pw) return false;
  const tag = name + '|' + createHash('sha256').update(String(pw)).digest('hex');
  if (ok.get(tag) === stored) return true;
  const [kind, salt, hex] = String(stored).split('$');
  if (kind !== 'scrypt' || !salt || !hex) return false;
  const want = Buffer.from(hex, 'hex');
  const got = scryptSync(String(pw), Buffer.from(salt, 'hex'), want.length);
  const good = got.length === want.length && timingSafeEqual(got, want);
  if (good) { ok.set(tag, stored); if (ok.size > 200) ok.delete(ok.keys().next().value); }
  return good;
}

const secretKey = () => createHash('sha256').update('miraistack-desk|' + (process.env.DESK_SECRET || process.env.BLOB_READ_WRITE_TOKEN || '')).digest();
export function seal(text) {
  if (!text) return '';
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', secretKey(), iv);
  const enc = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return 'v1.' + iv.toString('base64') + '.' + c.getAuthTag().toString('base64') + '.' + enc.toString('base64');
}
export function unseal(box) {
  if (!box) return '';
  try {
    const [, iv, tag, enc] = String(box).split('.');
    const d = createDecipheriv('aes-256-gcm', secretKey(), Buffer.from(iv, 'base64'));
    d.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(enc, 'base64')), d.final()]).toString('utf8');
  } catch { return ''; }
}

// What one person may see about a team member. Credentials never leave the server.
export function publicUser(name, u, full) {
  const out = { name, role: u.role || 'admin', active: u.active !== false, title: u.title || '' };
  if (full) Object.assign(out, { rate: +u.rate || 0, flat: +u.flat || 0, ext: u.ext || '', phone: u.phone || '', email: u.email || '', hasLogin: !!u.hash, env: !!u.env });
  out.mail = { user: u.mail?.user || '', host: u.mail?.host || '', ready: !!(u.mail?.user && u.mail?.pass) };
  return out;
}
