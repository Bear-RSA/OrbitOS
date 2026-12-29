import { mailHostOf, smtpOptions } from "./mail-hosts";
import nodemailer from "nodemailer";
import { adminDb } from "@/lib/firebase/admin";
import type { DeskDoc, DeskOp } from "./ops";
import { readDeskMail, readDeskPeople, type DeskPerson } from "./people";
import { unseal } from "./seal";

/* ------------------------------------------------------------------ */
/*  What a prospect can do from the quote on their concept website     */
/*                                                                     */
/*  Brought over from the standalone desk (Mirai2027 platform/api/     */
/*  respond.js): Accept, Feedback and Book a callback. The route is    */
/*  app/s/[id]/respond; this file holds the rules it follows.          */
/* ------------------------------------------------------------------ */

export const TZ = 2 * 3600e3; // South Africa: UTC+2 all year
export const DAY = 86400e3;

export const txt = (v: unknown, n: number) =>
  String(v ?? "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b-\u001f]/g, "")
    .trim()
    .slice(0, n);
const pad = (n: number) => String(n).padStart(2, "0");

export interface Host {
  name: string;
  email: string;
  sender: { user: string; pass: string; host: string } | null;
}

const emailOf = async (p: DeskPerson | undefined): Promise<string> => {
  if (!p) return "";
  const own = (await adminDb.collection("users").doc(p.uid).get()).data()?.email;
  return txt(own || p.mail.user, 120);
};

/**
 * Who takes the call: the lead's owner, else the first admin. Email goes to
 * their OrbitOS address (or their Zoho mailbox), sent through their own Zoho
 * login, or any admin's when they have not connected one.
 */
export async function hostFor(orgId: string, lead: DeskDoc): Promise<Host> {
  const people = await readDeskPeople(orgId);
  const admins = people.filter((p) => p.role === "admin");
  const owner = people.find((p) => p.name === lead.owner);
  const host = owner || admins.find((p) => p.mail.ready) || admins[0];
  const name = host?.name || String(lead.owner || "") || "MiraiStack";
  const email = (await emailOf(host)) || (await emailOf(admins.find((p) => p.mail.ready)));
  const via = host?.mail.ready ? host : admins.find((p) => p.mail.ready);
  let sender: Host["sender"] = null;
  if (via) {
    const mail = await readDeskMail(orgId, via.uid);
    const pass = unseal(mail?.pass);
    if (mail && pass) sender = { user: mail.user, pass, host: mailHostOf(mail.host).host };
  }
  return { name, email, sender };
}

export async function notify(host: Host, subject: string, text: string, ics?: string): Promise<boolean | string> {
  if (!host.email || !host.sender?.pass) return false;
  if (process.env.RESPOND_DRY_MAIL) return "dry-run: would email " + host.email + (ics ? " with an invite" : "");
  try {
    const t = nodemailer.createTransport(smtpOptions(host.sender.host, host.sender.user, host.sender.pass, 10_000));
    await t.sendMail({
      from: { name: "MiraiStack desk", address: host.sender.user },
      to: host.email,
      subject,
      text,
      ...(ics ? { icalEvent: { method: "REQUEST", filename: "callback.ics", content: ics } } : {}),
    });
    return true;
  } catch {
    return false;
  }
}

/** South African public holidays (a Sunday holiday moves to Monday), Good Friday and Family Day. */
export function holidays(y: number): Set<string> {
  const fixed = ["01-01", "03-21", "04-27", "05-01", "06-16", "08-09", "09-24", "12-16", "12-25", "12-26"].map(
    (d) => new Date(y + "-" + d + "T00:00:00Z")
  );
  const a = y % 19,
    b = Math.floor(y / 100),
    c = y % 100,
    d = Math.floor(b / 4),
    e = b % 4,
    f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30,
    i = Math.floor(c / 4),
    k = c % 4,
    L = (32 + 2 * e + 2 * i - h - k) % 7,
    m = Math.floor((a + 11 * h + 22 * L) / 451);
  const easter = Date.UTC(y, Math.floor((h + L - 7 * m + 114) / 31) - 1, ((h + L - 7 * m + 114) % 31) + 1);
  const out = new Set([easter - 2 * DAY, easter + DAY].map((t) => new Date(t).toISOString().slice(0, 10)));
  for (const x of fixed) {
    out.add(x.toISOString().slice(0, 10));
    if (x.getUTCDay() === 0) out.add(new Date(+x + DAY).toISOString().slice(0, 10));
  }
  return out;
}

/** Weekday slots, 09:00 to 16:30 every 30 minutes, from the next working day for two weeks. */
export function slots(events: DeskDoc[], host: string, now = Date.now()) {
  const taken = new Set(
    events.filter((e) => e && e.type === "Callback" && e.host === host && e.status !== "Cancelled").map((e) => e.date + "T" + e.time)
  );
  const local = now + TZ;
  const out: Array<{ date: string; times: string[] }> = [];
  for (let d = 1; out.length < 10 && d < 21; d++) {
    const day = new Date(local + d * DAY);
    const wd = day.getUTCDay();
    if (wd === 0 || wd === 6) continue;
    const date = day.toISOString().slice(0, 10);
    if (holidays(day.getUTCFullYear()).has(date)) continue;
    const times: string[] = [];
    for (let m = 9 * 60; m <= 16 * 60 + 30; m += 30) {
      const t = pad(Math.floor(m / 60)) + ":" + pad(m % 60);
      if (!taken.has(date + "T" + t)) times.push(t);
    }
    if (times.length) out.push({ date, times });
  }
  return out;
}

const icsEsc = (s: string) => String(s).replace(/\\/g, "\\\\").replace(/[,;]/g, (m) => "\\" + m).replace(/\r?\n/g, "\\n");
const icsTime = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export function ics(o: {
  uid: string;
  start: number;
  title: string;
  desc: string;
  method: "REQUEST" | "PUBLISH";
  organizer?: string;
  attendee?: { name: string; email: string } | null;
}): string {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//MiraiStack//Desk//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:" + o.method,
    "BEGIN:VEVENT",
    "UID:" + o.uid + "@miraistack.co.za",
    "DTSTAMP:" + icsTime(Date.now()),
    "DTSTART:" + icsTime(o.start),
    "DTEND:" + icsTime(o.start + 30 * 60e3),
    "SUMMARY:" + icsEsc(o.title),
    "DESCRIPTION:" + icsEsc(o.desc),
    ...(o.organizer ? ["ORGANIZER;CN=MiraiStack:mailto:" + o.organizer] : []),
    ...(o.attendee ? ["ATTENDEE;CN=" + icsEsc(o.attendee.name) + ";RSVP=TRUE:mailto:" + o.attendee.email] : []),
    "BEGIN:VALARM",
    "TRIGGER:-PT15M",
    "ACTION:DISPLAY",
    "DESCRIPTION:" + icsEsc(o.title),
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

export type { DeskOp };

/**
 * CORS for a premium concept site: only the lead's own `concept` origin, over
 * https, may read the answer from /s/<lead>/respond. Every other origin gets
 * no header, so the browser keeps the response from it.
 */
export function corsFor(origin: string | null, concept: unknown): Record<string, string> {
  if (!origin || typeof concept !== "string" || !concept) return {};
  try {
    const own = new URL(concept);
    if (own.protocol === "https:" && own.origin === origin) return { "Access-Control-Allow-Origin": origin, Vary: "Origin" };
  } catch {
    /* not a link */
  }
  return {};
}

/* ------------------------------------------------------------------ */
/*  The quote the client accepted, with the optional extras they       */
/*  ticked under the price (prices as the desk saved them on the site) */
/* ------------------------------------------------------------------ */

type Line = { amt?: unknown; mo?: unknown };
/** `monthly` is the running cost of an extra that also has a once-off setup price. */
export type Extra = { name: string; price: number; unit: string; mo: boolean; monthly?: number };
type ExtraIn = { name?: unknown; price?: unknown; unit?: unknown; monthly?: unknown };

/**
 * A desk-generated site keeps its extras in `lead.gen.extras` (five at most).
 * A premium concept site (built in integrations/mirai2027) has no `gen`: its
 * quote is saved on the lead as `offer` when the site is attached, with the
 * build and care plan in `price` and `host`, so the prices the client ticks
 * are always the desk's, never the page's.
 */
export function extrasOf(lead: Record<string, unknown>): ExtraIn[] {
  const gen = (lead.gen || null) as { extras?: ExtraIn[] } | null;
  if (gen) return Array.isArray(gen.extras) ? gen.extras.slice(0, 5) : [];
  const offer = (lead.offer || null) as { extras?: ExtraIn[] } | null;
  return offer && Array.isArray(offer.extras) ? offer.extras.slice(0, 8) : [];
}

export function acceptedQuote(lead: Record<string, unknown>, prop: Record<string, unknown> | null, ticks: unknown) {
  const lines = prop && Array.isArray(prop.lines) && prop.lines.length
    ? (prop.lines as Line[])
    : ([lead.price ? { amt: lead.price } : null, lead.host ? { amt: lead.host, mo: true } : null].filter(Boolean) as Line[]);
  const sum = (a: Line[]) => a.reduce((s, x) => s + (Number(x.amt) || 0), 0);
  const all = extrasOf(lead);
  const picked: Extra[] = [...new Set((Array.isArray(ticks) ? ticks : []).map(Number))]
    .filter((i) => Number.isInteger(i) && all[i] && Number(all[i].price) > 0)
    .map((i) => {
      const unit = String(all[i].unit || "once");
      const mo = unit === "month" || unit === "mailbox";
      const monthly = !mo && Number(all[i].monthly) > 0 ? Number(all[i].monthly) : 0;
      return { name: txt(all[i].name, 80), price: Number(all[i].price), unit, mo, ...(monthly ? { monthly } : {}) };
    });
  const extra = (mo: boolean) =>
    picked.reduce((s, x) => s + (x.mo === mo ? x.price : 0) + (mo && !x.mo ? x.monthly || 0 : 0), 0);
  const once = (prop && Number(prop.once) > 0 ? Number(prop.once) : sum(lines.filter((x) => !x.mo))) + extra(false);
  const monthly = sum(lines.filter((x) => x.mo)) + extra(true);
  const rand = (n: number) => "R" + Math.round(n).toLocaleString("en-US");
  const label = (x: Extra) => `${x.name} (${rand(x.price)}${x.mo ? " a month" : x.monthly ? " + " + rand(x.monthly) + " a month" : ""})`;
  const text =
    (picked.length ? ` Extras: ${picked.map(label).join(", ")}.` : "") +
    (once ? ` Once-off ${rand(once)}${monthly ? ", then " + rand(monthly) + " a month" : ""}.` : "");
  return { picked, once, monthly, text };
}
