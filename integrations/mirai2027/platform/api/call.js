// Click-to-call through Zadarma: their PBX rings the caller's own extension
// (softphone, desk phone or the Zadarma app) first, then dials the client.
// Docs: https://zadarma.com/en/support/api  (GET /v1/request/callback/)
import { createHmac, createHash } from 'node:crypto';
import { whoIs, mutate } from './_store.js';
import { checkOps } from './_access.js';
import { readUsers, writeUsers, unseal } from './_users.js';

const API = 'https://api.zadarma.com';

// Zadarma signature: base64(hex(hmac_sha1(method + query + md5(query), secret)))
export async function zadarma(method, params, key, secret, http = 'GET') {
  const q = new URLSearchParams(Object.entries(params).sort(([a], [b]) => a.localeCompare(b))).toString();
  const sign = Buffer.from(createHmac('sha1', secret).update(method + q + createHash('md5').update(q).digest('hex')).digest('hex')).toString('base64');
  const get = http === 'GET';
  const r = await fetch(API + method + (get && q ? '?' + q : ''), { method: http, headers: { Authorization: key + ':' + sign, ...(get ? {} : { 'content-type': 'application/x-www-form-urlencoded' }) }, body: get ? undefined : q });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.status !== 'success') throw Object.assign(new Error(j.message || ('Zadarma said ' + r.status)), { status: 502 });
  return j;
}

// South African numbers to international form: 031 123 4567 -> 27311234567
export function e164(raw) {
  let d = String(raw || '').replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  else if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = '27' + d.slice(1);
  return /^\d{9,15}$/.test(d) ? d : '';
}

const CALLS_LOCKED = true;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const who = await whoIs(req);
  if (!who.ok) return res.status(401).json({ error: 'Wrong password' });
  // Calling is locked for now; set CALLS_LOCKED to false to switch it back on.
  if (CALLS_LOCKED) return res.status(403).json({ error: 'Calling is switched off for now' });
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const data = await readUsers(true);
  const key = data.phone?.key, secret = unseal(data.phone?.secret);
  if (!key || !secret) return res.status(400).json({ error: 'The phone line is not connected yet: an admin adds the Zadarma API key in Settings' });
  try {
    if (b.test) {
      const j = await zadarma('/v1/info/balance/', {}, key, secret);
      return res.status(200).json({ ok: true, balance: j.balance, currency: j.currency });
    }
    const ext = (who.user && data.users?.[who.user]?.ext) || '';
    if (!ext) return res.status(400).json({ error: 'Your extension is not set: add your Zadarma extension number under My profile' });
    // Browser phone: make sure this site may host Zadarma's WebRTC phone, then hand out a 72-hour key for this person's extension.
    if (b.webrtc) {
      const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].split(':')[0].trim().toLowerCase();
      if (host && host !== 'localhost' && !(data.phone.webrtc || []).includes(host)) {
        const info = await zadarma('/v1/webrtc/', {}, key, secret).catch(() => ({}));
        if (!info.is_exists) await zadarma('/v1/webrtc/create/', { domain: host }, key, secret, 'POST');
        else if (!JSON.stringify(info.domains || []).toLowerCase().includes(host)) await zadarma('/v1/webrtc/domain/', { domain: host }, key, secret, 'POST');
        data.phone.webrtc = [...(data.phone.webrtc || []), host].slice(-10);
        await writeUsers(data);
      }
      // The WebRTC phone signs in with the full PBX login, "<pbx id>-<extension>".
      let sip = ext;
      if (/^\d{1,6}$/.test(ext)) {
        if (!data.phone.pbx) { const p = await zadarma('/v1/pbx/internal/', {}, key, secret); data.phone.pbx = String(p.pbx_id || ''); if (data.phone.pbx) await writeUsers(data); }
        if (data.phone.pbx) sip = data.phone.pbx + '-' + ext;
      }
      const j = await zadarma('/v1/webrtc/get_key/', { sip }, key, secret);
      return res.status(200).json({ ok: true, key: j.key, sip });
    }
    const to = e164(b.to);
    if (!to) return res.status(400).json({ error: 'That phone number does not look right' });
    await zadarma('/v1/request/callback/', { from: ext, to, sip: ext }, key, secret);
    if (b.lead) {
      const ops = [{ col: 'leads', id: String(b.lead), push: { field: 'log', item: { text: 'Call started through the desk phone to ' + b.to, call: { via: 'zadarma', to } } } }];
      await mutate(ops, who.user, s => { checkOps(s, ops, who); if (!s.leads?.[b.lead]) throw Object.assign(new Error('Lead not found'), { status: 404 }); }).catch(() => {});
    }
    res.status(200).json({ ok: true, message: 'Your phone will ring first. Answer it and the desk dials the client.' });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.status ? 'Zadarma: ' + e.message : 'Could not start the call' });
  }
}
