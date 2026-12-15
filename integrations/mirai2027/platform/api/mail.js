// Send email from a team member's own Zoho Mail address over SMTP, and log
// it on the lead. Each person stores their Zoho address and an app-specific
// password under My profile; the password is encrypted at rest.
import nodemailer from 'nodemailer';
import { whoIs, mutate } from './_store.js';
import { checkOps } from './_access.js';
import { readUsers, unseal } from './_users.js';

export const config = { maxDuration: 30 };
const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;
const OPT_OUT = 'If you would rather not hear from us, reply "unsubscribe" and we will remove your details.';

const friendly = e => {
  const m = String(e?.message || e || '');
  if (/535|auth|credentials|Invalid login/i.test(m)) return 'Zoho refused the login. Use an app password from your Zoho account (accounts.zoho.com, Security, App passwords) and check the mail server under My profile.';
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|timeout/i.test(m)) return 'Could not reach the Zoho mail server. Check the server choice under My profile.';
  if (/550|553|relay|not allowed/i.test(m)) return 'Zoho would not send from that address. The sender must be your own Zoho mailbox.';
  return 'Zoho could not send the email: ' + m.slice(0, 160);
};

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const who = await whoIs(req);
  if (!who.ok) return res.status(401).json({ error: 'Wrong password' });
  if (!who.user) return res.status(400).json({ error: 'Sign in with your own name and password to send email' });
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const u = (await readUsers(true)).users?.[who.user] || {};
  const pass = unseal(u.mail?.pass);
  if (!u.mail?.user || !pass) return res.status(400).json({ error: 'Connect your Zoho mailbox under My profile first' });
  const t = nodemailer.createTransport({ host: u.mail.host || 'smtppro.zoho.com', port: 465, secure: true, auth: { user: u.mail.user, pass }, connectionTimeout: 12000, greetingTimeout: 12000 });
  try {
    if (b.test) {
      await t.verify();
      return res.status(200).json({ ok: true, message: 'Connected to Zoho as ' + u.mail.user });
    }
    const to = String(b.to || '').split(/[,;\s]+/).filter(Boolean);
    if (!to.length || to.length > 10 || !to.every(x => EMAIL.test(x))) return res.status(400).json({ error: 'Check the To address' });
    const subject = String(b.subject || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 200);
    let text = String(b.text || '').trim().slice(0, 20000);
    if (!subject || !text) return res.status(400).json({ error: 'Add a subject and a message' });
    if (!/unsubscribe|opt out|opt-out/i.test(text)) text += '\n\n' + OPT_OUT; // POPIA: every outreach email carries an opt-out
    const attachments = [];
    if (b.attach?.data) {
      const buf = Buffer.from(String(b.attach.data), 'base64');
      if (buf.length > 6 * 1024 * 1024) return res.status(400).json({ error: 'The attachment is over 6 MB' });
      attachments.push({ filename: String(b.attach.name || 'attachment.pdf').replace(/[^\w.\- ]+/g, '').slice(0, 100) || 'attachment.pdf', content: buf, contentType: String(b.attach.type || 'application/pdf') });
    }
    const info = await t.sendMail({ from: { name: who.user + ' | MiraiStack', address: u.mail.user }, to, subject, text, attachments });
    let state = null;
    if (b.lead) {
      const ops = [{ col: 'leads', id: String(b.lead), set: { lastTouch: new Date().toISOString().slice(0, 10) }, push: { field: 'log', item: { text: 'Email sent to ' + to.join(', ') + ': ' + subject, email: { to, subject, id: info.messageId || '' } } } }];
      try { state = await mutate(ops, who.user, s => { checkOps(s, ops, who); if (!s.leads?.[b.lead]) throw Object.assign(new Error('Lead not found'), { status: 404 }); }); } catch { /* the email went; logging is best effort */ }
    }
    res.status(200).json({ ok: true, message: 'Sent from ' + u.mail.user, logged: !!state });
  } catch (e) {
    res.status(502).json({ error: friendly(e) });
  }
}
