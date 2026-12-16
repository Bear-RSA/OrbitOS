// What a prospect can do from the quote on their concept website's review tab.
// Public (no team password): it only ever touches the lead the page belongs to,
// and only leads that have a published concept site.
//   GET  /api/respond?lead=ID                 -> free callback slots + who will call
//   POST {lead, action:'accept', name, agree}  -> stage "Quote accepted", proposal Accepted
//   POST {lead, action:'feedback', name, contact, message} -> note on the lead, stage moves on
//   POST {lead, action:'callback', name, phone, slot, note} -> desk calendar event, stage
//        "Call booked", and a calendar invite emailed to the lead's owner (or an admin)
import nodemailer from 'nodemailer';
import { readState, mutate } from './_store.js';
import { readUsers, unseal } from './_users.js';

export const config = { maxDuration: 30 };
const TZ = 2 * 3600e3; // South Africa: UTC+2 all year
const DAY = 86400e3;
const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;
const EARLY = new Set(['Not contacted', 'Contacted', '', undefined]);
const BEFORE_CALL = new Set([...EARLY, 'Replied']);
const DONE = new Set(['Deposit paid (won)', 'Building', 'Live']);
const fail = (msg, status = 400) => Object.assign(new Error(msg), { status });
const txt = (v, n) => String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, n);
const pad = n => String(n).padStart(2, '0');

// Who takes the call: the lead's owner, else the first admin. Email goes to their
// profile address (or Zoho mailbox); it is sent through their own Zoho login, or
// any admin's when they have not connected one.
async function hostFor(l) {
  const users = (await readUsers(true)).users || {};
  const live = n => users[n] && users[n].active !== false;
  const mailOf = n => txt(users[n]?.email || users[n]?.mail?.user, 120);
  const admins = Object.keys(users).filter(n => live(n) && (users[n].role || 'admin') !== 'employee');
  const name = l.owner && live(l.owner) ? l.owner : (admins.find(mailOf) || admins[0] || l.owner || 'MiraiStack');
  const email = mailOf(name) || mailOf(admins.find(mailOf) || '');
  const canSend = n => users[n]?.mail?.user && users[n]?.mail?.pass;
  const sender = canSend(name) ? name : admins.find(canSend);
  return { name, email, sender: sender ? { user: users[sender].mail.user, pass: unseal(users[sender].mail.pass), host: users[sender].mail.host || 'smtppro.zoho.com' } : null };
}

async function notify(host, subject, text, ics) {
  if (!host.email || !host.sender?.pass) return false;
  if (process.env.RESPOND_DRY_MAIL) return 'dry-run: would email ' + host.email + (ics ? ' with an invite' : '');
  try {
    const t = nodemailer.createTransport({ host: host.sender.host, port: 465, secure: true, auth: { user: host.sender.user, pass: host.sender.pass }, connectionTimeout: 10000, greetingTimeout: 10000 });
    await t.sendMail({ from: { name: 'MiraiStack desk', address: host.sender.user }, to: host.email, subject, text, ...(ics ? { icalEvent: { method: 'REQUEST', filename: 'callback.ics', content: ics } } : {}) });
    return true;
  } catch { return false; }
}

// South African public holidays (a Sunday holiday moves to Monday), Good Friday and Family Day.
function holidays(y) {
  const fixed = ['01-01', '03-21', '04-27', '05-01', '06-16', '08-09', '09-24', '12-16', '12-25', '12-26'].map(d => new Date(y + '-' + d + 'T00:00:00Z'));
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, L = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * L) / 451);
  const easter = Date.UTC(y, Math.floor((h + L - 7 * m + 114) / 31) - 1, ((h + L - 7 * m + 114) % 31) + 1);
  const out = new Set([easter - 2 * DAY, easter + DAY].map(t => new Date(t).toISOString().slice(0, 10)));
  for (const x of fixed) { out.add(x.toISOString().slice(0, 10)); if (x.getUTCDay() === 0) out.add(new Date(+x + DAY).toISOString().slice(0, 10)); }
  return out;
}

// Weekday slots, 09:00 to 16:30 every 30 minutes, from the next working day for two weeks.
function slots(state, host) {
  const taken = new Set(Object.values(state.events || {}).filter(e => e && e.type === 'Callback' && e.host === host && e.status !== 'Cancelled').map(e => e.date + 'T' + e.time));
  const now = Date.now() + TZ, out = [];
  for (let d = 1; out.length < 10 && d < 21; d++) {
    const day = new Date(now + d * DAY), wd = day.getUTCDay();
    if (wd === 0 || wd === 6) continue;
    const date = day.toISOString().slice(0, 10);
    if (holidays(day.getUTCFullYear()).has(date)) continue;
    const times = [];
    for (let m = 9 * 60; m <= 16 * 60 + 30; m += 30) { const t = pad(m / 60 | 0) + ':' + pad(m % 60); if (!taken.has(date + 'T' + t)) times.push(t); }
    if (times.length) out.push({ date, times });
  }
  return out;
}

const icsEsc = s => String(s).replace(/\\/g, '\\\\').replace(/[,;]/g, m => '\\' + m).replace(/\r?\n/g, '\\n');
const icsTime = ms => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
function ics({ uid, start, title, desc, method, organizer, attendee }) {
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MiraiStack//Desk//EN', 'CALSCALE:GREGORIAN', 'METHOD:' + method, 'BEGIN:VEVENT', 'UID:' + uid + '@miraistack.co.za', 'DTSTAMP:' + icsTime(Date.now()),
    'DTSTART:' + icsTime(start), 'DTEND:' + icsTime(start + 30 * 60e3), 'SUMMARY:' + icsEsc(title), 'DESCRIPTION:' + icsEsc(desc),
    ...(organizer ? ['ORGANIZER;CN=MiraiStack:mailto:' + organizer] : []), ...(attendee ? ['ATTENDEE;CN=' + icsEsc(attendee.name) + ';RSVP=TRUE:mailto:' + attendee.email] : []),
    'BEGIN:VALARM', 'TRIGGER:-PT15M', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc(title), 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const q = req.method === 'GET' ? req.query : (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}));
    const id = String(q.lead || '');
    if (!/^[\w-]{1,80}$/.test(id)) throw fail('Bad link');
    const { state } = await readState();
    const l = state.leads?.[id];
    if (!l || !l.gen || l.kind === 'tender') throw fail('This page is no longer available', 404);
    const host = await hostFor(l);
    const first = txt(host.name, 40).split(' ')[0];

    if (req.method === 'GET') return res.status(200).json({ host: first, slots: slots(state, host.name), accepted: l.stage === 'Quote accepted' || DONE.has(l.stage) });
    if (req.method !== 'POST') throw fail('GET or POST', 405);
    if (txt(q.website, 10)) return res.status(200).json({ ok: true }); // bots fill the hidden field
    const recent = (l.log || []).filter(x => x && x.web && Date.parse(x.t) > Date.now() - DAY).length;
    if (recent >= 8) throw fail('We have your messages. Please call us if it is urgent.', 429);

    const name = txt(q.name, 80);
    if (name.length < 2) throw fail('Please add your name');
    const by = 'Website: ' + name.slice(0, 40);
    const today = new Date(Date.now() + TZ).toISOString().slice(0, 10);
    const biz = l.gen?.d?.name || l.name;
    const link = 'https://miraistack-desk.vercel.app/#leads';

    if (q.action === 'accept') {
      if (q.agree !== true) throw fail('Tick the box to accept the quote');
      const prop = Object.entries(state.proposals || {}).filter(([, p]) => p && p.lead === id).sort((a, b) => String(b[1].updatedAt || '').localeCompare(String(a[1].updatedAt || '')))[0];
      // The quote as the client saw it, plus the optional extras they ticked (prices as saved on the site).
      const P = prop?.[1], pl = P && Array.isArray(P.lines) && P.lines.length ? P.lines : [l.price ? { amt: l.price } : null, l.host ? { amt: l.host, mo: true } : null].filter(Boolean);
      const sum = a => a.reduce((s, x) => s + (+x.amt || 0), 0);
      const all = Array.isArray(l.gen?.extras) ? l.gen.extras.slice(0, 5) : [];
      const picked = [...new Set((Array.isArray(q.extras) ? q.extras : []).map(Number))].filter(i => Number.isInteger(i) && all[i] && +all[i].price > 0)
        .map(i => ({ name: txt(all[i].name, 80), price: +all[i].price, unit: String(all[i].unit || 'once'), mo: all[i].unit === 'month' || all[i].unit === 'mailbox' }));
      const once = (P && +P.once > 0 ? +P.once : sum(pl.filter(x => !x.mo))) + picked.filter(x => !x.mo).reduce((s, x) => s + x.price, 0);
      const monthly = sum(pl.filter(x => x.mo)) + picked.filter(x => x.mo).reduce((s, x) => s + x.price, 0);
      const rand = n => 'R' + Math.round(n).toLocaleString('en-US');
      const xText = picked.length ? ` Extras: ${picked.map(x => x.name + ' (' + rand(x.price) + (x.mo ? ' a month' : '') + ')').join(', ')}.` : '';
      const totText = once ? ` Once-off ${rand(once)}${monthly ? ', then ' + rand(monthly) + ' a month' : ''}.` : '';
      const ops = [{ col: 'leads', id, set: { ...(DONE.has(l.stage) ? {} : { stage: 'Quote accepted' }), resp: 'Interested', respAt: today, next: today, accepted: { name, at: new Date().toISOString(), proposal: prop?.[0] || '', extras: picked, once, monthly } }, push: { field: 'log', item: { text: `Quote accepted on the website by ${name}.${xText}${totText} Send the deposit invoice.`, web: true } } }];
      if (prop) ops.push({ col: 'proposals', id: prop[0], set: { status: 'Accepted' } });
      await mutate(ops, by);
      const sent = await notify(host, `Quote accepted: ${biz}`, `${name} accepted the quote for ${biz} on their concept website.${xText}${totText}\n\nNext: send the deposit invoice. The lead is now in Quote accepted.\n${link}`);
      return res.status(200).json({ ok: true, message: `Thank you, ${name.split(' ')[0]}. ${first} will be in touch today with the deposit invoice and the start date.`, notified: sent });
    }

    if (q.action === 'feedback') {
      const message = txt(q.message, 2000), contact = txt(q.contact, 120);
      if (message.length < 3) throw fail('Please write your feedback');
      const set = { next: today, ...(!l.resp || l.resp === 'No response yet' ? { resp: 'Responded', respAt: today } : {}) };
      if (EARLY.has(l.stage)) set.stage = 'Replied';
      await mutate([{ col: 'leads', id, set, push: { field: 'log', item: { text: `Feedback from the website (${name}${contact ? ', ' + contact : ''}): ${message}`, web: true, feedback: true } } }], by);
      const sent = await notify(host, `Feedback on the quote: ${biz}`, `${name}${contact ? ' (' + contact + ')' : ''} sent feedback on the ${biz} quote:\n\n${message}\n\nIt is saved on the lead.\n${link}`);
      return res.status(200).json({ ok: true, message: `Thank you, ${name.split(' ')[0]}. ${first} has your feedback and will reply${contact ? '' : ' using the details we have for you'}.`, notified: sent });
    }

    if (q.action === 'callback') {
      const phone = txt(q.phone, 30), note = txt(q.note, 500), slot = String(q.slot || '');
      if (phone.replace(/\D/g, '').length < 9) throw fail('Please add a phone number we can call');
      const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(slot);
      if (!m || !slots(state, host.name).some(d => d.date === m[1] && d.times.includes(m[2]))) throw fail('That time has just been taken. Please pick another.', 409);
      const [date, time] = [m[1], m[2]];
      const start = Date.parse(date + 'T' + time + ':00Z') - TZ;
      const end = new Date(start + 30 * 60e3 + TZ).toISOString().slice(11, 16);
      const evId = ('cb-' + id).slice(0, 60) + '-' + Date.now().toString(36);
      const title = `Callback: ${name}, ${biz}`;
      const desc = `Call ${name} on ${phone} about the ${biz} quote.${note ? '\nThey wrote: ' + note : ''}`;
      await mutate([
        { col: 'events', id: evId, set: { title, brand: 'MiraiStack', type: 'Callback', role: 'Hosting', date, time, endTime: end, repeat: 'none', venue: 'Phone: ' + phone, link: '', status: 'Going', people: host.name, host: host.name, lead: id, notes: desc } },
        { col: 'leads', id, set: { ...(BEFORE_CALL.has(l.stage) ? { stage: 'Call booked' } : {}), resp: 'Interested', respAt: today, next: date, callback: { date, time, name, phone, event: evId } }, push: { field: 'log', item: { text: `Callback booked on the website for ${date} at ${time} with ${host.name}: ${name}, ${phone}.${note ? ' Note: ' + note : ''}`, web: true } } },
      ], by);
      const invite = ics({ uid: evId, start, title, desc, method: 'REQUEST', organizer: host.sender?.user, attendee: host.email ? { name: host.name, email: host.email } : null });
      const sent = await notify(host, `Callback booked: ${biz}, ${date} at ${time}`, `${desc}\n\nIt is in the desk calendar under Events, and the lead is now in Call booked.\n${link}`, invite);
      const mine = ics({ uid: evId + '-guest', start, title: `Call from ${first} at MiraiStack`, desc: `${first} from MiraiStack will call you on ${phone} about your new website.`, method: 'PUBLISH' });
      return res.status(200).json({ ok: true, message: `Booked. ${first} will call you on ${phone} on ${new Date(start + TZ).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })} at ${time}.`, ics: mine, notified: sent });
    }
    throw fail('Unknown action');
  } catch (e) {
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Something went wrong. Please call us instead.' });
  }
}
