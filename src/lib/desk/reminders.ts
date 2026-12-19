import { cleanCompany, cleanInvoice, invoiceTotals, longDate, payLinkFor, rand } from "./invoice";

/* ------------------------------------------------------------------ */
/*  Payment reminders                                                  */
/*                                                                     */
/*  A sent invoice that is not paid earns a reminder a few days before */
/*  it is due and on set days after. Each step goes out once, recorded */
/*  on the invoice as `reminders`, and never more than one a day for   */
/*  one invoice. A late run sends the latest step it has reached, not  */
/*  every step it missed.                                              */
/*                                                                     */
/*  The policy lives in the desk's settings as `reminders`, and is     */
/*  written only through /api/desk/reminders: turning on automatic     */
/*  sending names the admin whose mailbox the morning run sends from,  */
/*  and only that admin can make themselves the sender.                */
/*                                                                     */
/*  Pure: which invoices are due a reminder, and what it says.         */
/* ------------------------------------------------------------------ */

export interface ReminderSender {
  uid: string;
  name: string;
  email: string;
}

export interface ReminderPolicy {
  /** Reminders are worked out at all. */
  on: boolean;
  /** Days before the due date for a heads-up; 0 for none. */
  before: number;
  /** Days after the due date, smallest first. */
  after: number[];
  /** The morning run sends them, from `from`'s mailbox. */
  auto: boolean;
  from: ReminderSender | null;
}

export const DEFAULT_REMINDERS: ReminderPolicy = { on: true, before: 2, after: [3, 7, 14], auto: false, from: null };
const MAX_STEPS = 6;

const int = (v: unknown, min: number, max: number): number | null => {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};

export function cleanReminderPolicy(raw: unknown): ReminderPolicy {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_REMINDERS, after: [...DEFAULT_REMINDERS.after] };
  const r = raw as Record<string, unknown>;
  const after = Array.isArray(r.after)
    ? [...new Set(r.after.map((d) => int(d, 1, 120)).filter((d): d is number => d !== null))].sort((a, b) => a - b).slice(0, MAX_STEPS)
    : [...DEFAULT_REMINDERS.after];
  const f = r.from && typeof r.from === "object" ? (r.from as Record<string, unknown>) : null;
  const from =
    f && typeof f.uid === "string" && /^[\w-]{1,128}$/.test(f.uid)
      ? { uid: f.uid, name: String(f.name || "").slice(0, 120), email: String(f.email || "").slice(0, 200) }
      : null;
  return {
    on: r.on !== false,
    before: int(r.before, 0, 30) ?? DEFAULT_REMINDERS.before,
    after,
    auto: r.auto === true && !!from,
    from,
  };
}

/** Whole days from `a` to `b`, both "YYYY-MM-DD". */
export function daysBetween(a: string, b: string): number {
  const t = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  return Math.round((t(b) - t(a)) / 864e5);
}

const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;
const DAY = /^\d{4}-\d\d-\d\d$/;

/** Where a reminder for this invoice goes: the address it was sent to, else the client's. */
export function reminderTo(inv: Record<string, unknown>): string[] {
  const client = (inv.client && typeof inv.client === "object" ? inv.client : {}) as Record<string, unknown>;
  const raw = String(inv.sentTo || client.email || "");
  return raw.split(/[,;\s]+/).filter((x) => EMAIL.test(x)).slice(0, 5);
}

interface SentReminder {
  step?: unknown;
  t?: unknown;
}

/**
 * The reminder this invoice is due today, if any. `days` is how late it is:
 * negative before the due date.
 */
export function reminderStep(
  inv: Record<string, unknown>,
  policy: ReminderPolicy,
  today: string
): { step: string; days: number; nth: number; last: boolean } | null {
  if (!policy.on || inv.status !== "Sent") return null;
  const due = String(inv.due || "");
  if (!DAY.test(due) || !reminderTo(inv).length) return null;

  const sent = (Array.isArray(inv.reminders) ? (inv.reminders as SentReminder[]) : []).filter(Boolean);
  if (sent.some((r) => String(r.t || "").slice(0, 10) === today)) return null;
  const done = new Set(sent.map((r) => String(r.step)));

  const days = daysBetween(due, today);
  if (days < 0) {
    if (policy.before > 0 && -days <= policy.before && !done.has("before")) return { step: "before", days, nth: 0, last: false };
    return null;
  }
  const reached = policy.after.filter((d) => d <= days);
  if (!reached.length) return null;
  const at = reached[reached.length - 1];
  const step = `late-${at}`;
  if (done.has(step)) return null;
  const nth = policy.after.indexOf(at) + 1;
  return { step, days, nth, last: nth === policy.after.length && nth > 1 };
}

export interface DueReminder {
  id: string;
  number: string;
  client: string;
  to: string[];
  step: string;
  days: number;
  nth: number;
  last: boolean;
  amount: number;
  due: string;
  lead: string | null;
}

/** Every reminder due today, the latest invoices first. */
export function remindersDue(
  invoices: Array<Record<string, unknown> & { id: string }>,
  policy: ReminderPolicy,
  company: unknown,
  today: string
): DueReminder[] {
  const out: DueReminder[] = [];
  for (const inv of invoices) {
    const s = reminderStep(inv, policy, today);
    if (!s) continue;
    const clean = cleanInvoice(inv);
    const co = cleanCompany(inv.co && typeof inv.co === "object" ? inv.co : company);
    out.push({
      id: inv.id,
      number: clean.number,
      client: clean.client.name,
      to: reminderTo(inv),
      ...s,
      amount: invoiceTotals(clean, co).due,
      due: clean.due,
      lead: typeof inv.lead === "string" && inv.lead ? inv.lead : null,
    });
  }
  return out.sort((a, b) => b.days - a.days);
}

/** What the reminder says: gentle first, plainer as it gets later. */
export function reminderMessage(
  r: Pick<DueReminder, "number" | "step" | "days" | "nth" | "last" | "amount" | "due">,
  inv: Record<string, unknown>,
  company: unknown,
  senderName: string,
  /** The invoice's own Pay online link, while the workspace takes payments online. */
  payUrl?: string
): { subject: string; text: string } {
  const clean = cleanInvoice(inv);
  const co = cleanCompany(inv.co && typeof inv.co === "object" ? inv.co : company);
  const first = clean.client.contact.split(" ")[0] || "there";
  const amount = rand(r.amount);
  const when = longDate(r.due);
  const title = co.vat ? "tax invoice" : "invoice";

  let subject: string;
  let opening: string;
  if (r.step === "before") {
    subject = `Reminder: ${title} ${r.number} is due on ${when}`;
    opening = `A quick reminder that ${title} ${r.number} for ${amount} is due on ${when}.`;
  } else if (r.last) {
    subject = `Final reminder: ${title} ${r.number} is ${r.days} days overdue`;
    opening = `${cap(title)} ${r.number} for ${amount} was due on ${when} and is now ${r.days} days overdue. Please pay it as soon as you can, or reply to let us know when it will be paid.`;
  } else if (r.nth > 1) {
    subject = `Second reminder: ${title} ${r.number} is overdue`;
    opening = `We have not yet received payment for ${title} ${r.number} for ${amount}, which was due on ${when}.`;
  } else {
    subject = `Friendly reminder: ${title} ${r.number} was due on ${when}`;
    opening = `Just a friendly reminder that ${title} ${r.number} for ${amount} was due on ${when}. It may simply have slipped through.`;
  }

  const bank = [
    co.bank && `Bank: ${co.bank}`,
    `Account holder: ${co.holder || co.name}`,
    co.account && `Account number: ${co.account}`,
    co.branch && `Branch code: ${co.branch}`,
    `Reference: ${r.number}`,
  ].filter(Boolean);
  const link = payUrl || payLinkFor(co, r.number, r.amount);

  const text = [
    `Hi ${first},`,
    opening,
    co.account ? `You can pay by EFT to:\n${bank.join("\n")}` : "",
    link ? `Or pay online: ${link}` : "",
    "If you have already paid, thank you, and please ignore this email or reply with the proof of payment so we can update our records. Reply if you need the invoice sent again.",
    `Thank you,\n${senderName}\n${co.name}`,
  ]
    .filter(Boolean)
    .join("\n\n");
  return { subject, text };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
