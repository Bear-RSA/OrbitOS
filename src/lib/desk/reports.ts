import { cleanCompany, cleanInvoice, invoiceTotals } from "./invoice";
import { cleanPayslip, payslipTotals } from "./payslip";
import { daysBetween } from "./reminders";
import { occurrences } from "./stats";
import type { DeskDoc } from "./ops";

/* ------------------------------------------------------------------ */
/*  The owner's reports                                                */
/*                                                                     */
/*  Four questions, answered from what the desk already holds:         */
/*    Cash      what the bank balance will be over the next 90 days    */
/*    Sales     who wins, how often, and what is still in the pipeline */
/*    Getting paid  how long clients take, and what is owed by age     */
/*    Payroll   what the team costs against the money coming in        */
/*                                                                     */
/*  Money in and out comes from the money calendar (which already      */
/*  holds salaries, debit orders and paid invoices); invoices sent but */
/*  not yet due are added on their due date. Overdue invoices are left */
/*  out of the forecast and shown on their own: counting money that is */
/*  already late would flatter it.                                     */
/*                                                                     */
/*  Pure, so it can be tested; /api/desk/reports serves it to admins.  */
/* ------------------------------------------------------------------ */

type Doc = DeskDoc & { id: string };

export interface DeskBooks {
  leads: Doc[];
  proposals: Doc[];
  invoices: Doc[];
  money: Doc[];
  payslips: Doc[];
  settings: Doc[];
}

const WON = new Set(["Deposit paid (won)", "Building", "Live", "Won"]);
const LOST = new Set(["Lost / opted out", "Lost"]);
const SHELVED = new Set(["Not now (revisit)", "Not bidding"]);
const STAGES = ["Not contacted", "Contacted", "Replied", "Call booked", "Scope confirmed", "Quote accepted"];
/** How likely an open deal at each stage is to be won, for the weighted pipeline. */
export const STAGE_ODDS: Record<string, number> = {
  "Not contacted": 0.02,
  Contacted: 0.05,
  Replied: 0.15,
  "Call booked": 0.25,
  "Scope confirmed": 0.4,
  "Quote accepted": 0.8,
};
const SALARIES = "Salaries and wages";

/** Rounded to cents, and never "-0". */
const r2 = (n: number) => Math.round(n * 100) / 100 || 0;
const day = (v: unknown) => (typeof v === "string" && /^\d{4}-\d\d-\d\d/.test(v) ? v.slice(0, 10) : "");
const amount = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
export function addDays(d: string, n: number): string {
  const t = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) + n));
  return t.toISOString().slice(0, 10);
}
const monthEnd = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  return `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
};
const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

function invoiceDue(inv: Doc, company: unknown): number {
  const co = cleanCompany(inv.co && typeof inv.co === "object" ? inv.co : company);
  return invoiceTotals(cleanInvoice(inv), co).due;
}

/** Each money-calendar entry's dated amounts between two days: + in, - out. Planned-only entries are left out. */
function moneyBetween(money: Doc[], from: string, to: string): Array<{ d: string; amt: number; category: string }> {
  const out: Array<{ d: string; amt: number; category: string }> = [];
  if (from > to) return out;
  for (const e of money) {
    if (e.planned) continue;
    const sign = e.type === "in" ? 1 : -1;
    for (const d of occurrences(e, from, to)) out.push({ d, amt: sign * amount(e.amount), category: String(e.category || "") });
  }
  return out;
}

/* ---------------- cash ---------------- */

export interface CashWeek {
  start: string;
  end: string;
  moneyIn: number;
  /** Of `moneyIn`, invoices sent and due that week. */
  fromInvoices: number;
  moneyOut: number;
  closing: number;
}

export interface CashDay {
  d: string;
  /** The balance at the end of the day. */
  balance: number;
  moneyIn: number;
  moneyOut: number;
}

export interface CashReport {
  /** The balance today: the last balance entered, moved on by the calendar since. */
  opening: number;
  /** The day the balance was last entered, or "" if it never was. */
  balanceAsOf: string;
  weeks: CashWeek[];
  /** Today, then each day of the forecast, for the chart. */
  daily: CashDay[];
  horizons: Array<{ days: number; moneyIn: number; moneyOut: number; closing: number }>;
  lowest: { date: string; balance: number };
  /** Invoices already late, not counted in the forecast. */
  overdue: { amount: number; count: number };
}

export function cashReport(b: DeskBooks, today: string, weeks = 13): CashReport {
  const finance: DeskDoc = b.settings.find((s) => s.id === "finance") ?? {};
  const company = b.settings.find((s) => s.id === "invoicing") ?? {};
  const asOf = day(finance.asOf);
  let opening = amount(finance.balance);
  if (asOf && asOf < today) opening += moneyBetween(b.money, addDays(asOf, 1), today).reduce((s, o) => s + o.amt, 0);

  const sent = b.invoices.filter((i) => i.status === "Sent" && day(i.due));
  const coming = sent.filter((i) => day(i.due) > today).map((i) => ({ d: day(i.due), amt: invoiceDue(i, company) }));
  const late = sent.filter((i) => day(i.due) <= today);

  // Every day's money in and out over the period, then the balance walked day by day.
  const last = addDays(today, weeks * 7);
  const flow = new Map<string, { i: number; o: number; f: number }>();
  const at = (d: string) => flow.get(d) ?? (flow.set(d, { i: 0, o: 0, f: 0 }), flow.get(d)!);
  for (const o of moneyBetween(b.money, addDays(today, 1), last)) {
    if (o.amt > 0) at(o.d).i += o.amt;
    else at(o.d).o -= o.amt;
  }
  for (const c of coming) if (c.d <= last) { at(c.d).i += c.amt; at(c.d).f += c.amt; }

  const daily: CashDay[] = [{ d: today, balance: r2(opening), moneyIn: 0, moneyOut: 0 }];
  let balance = opening;
  let lowest = { date: today, balance: r2(opening) };
  for (let k = 1; k <= weeks * 7; k++) {
    const d = addDays(today, k);
    const f = flow.get(d) ?? { i: 0, o: 0, f: 0 };
    balance += f.i - f.o;
    daily.push({ d, balance: r2(balance), moneyIn: r2(f.i), moneyOut: r2(f.o) });
    if (balance < lowest.balance) lowest = { date: d, balance: r2(balance) };
  }
  const out: CashWeek[] = [];
  for (let w = 0; w < weeks; w++) {
    const span = daily.slice(1 + w * 7, 8 + w * 7);
    const sum = (k: "i" | "o" | "f") => span.reduce((s, x) => s + (flow.get(x.d)?.[k] ?? 0), 0);
    out.push({ start: span[0].d, end: span[6].d, moneyIn: r2(sum("i")), fromInvoices: r2(sum("f")), moneyOut: r2(sum("o")), closing: span[6].balance });
  }

  const horizons = [30, 60, 90].map((days) => {
    const to = addDays(today, days);
    const cal = moneyBetween(b.money, addDays(today, 1), to);
    const inv = coming.filter((c) => c.d <= to).reduce((s, c) => s + c.amt, 0);
    const moneyIn = cal.filter((o) => o.amt > 0).reduce((s, o) => s + o.amt, 0) + inv;
    const moneyOut = -cal.filter((o) => o.amt < 0).reduce((s, o) => s + o.amt, 0);
    return { days, moneyIn: r2(moneyIn), moneyOut: r2(moneyOut), closing: r2(opening + moneyIn - moneyOut) };
  });

  return {
    opening: r2(opening),
    balanceAsOf: asOf,
    weeks: out,
    daily,
    horizons,
    lowest,
    overdue: { amount: r2(late.reduce((s, i) => s + invoiceDue(i, company), 0)), count: late.length },
  };
}

/* ---------------- sales ---------------- */

export interface RepRow {
  owner: string;
  leads: number;
  open: number;
  won: number;
  lost: number;
  /** Won out of the deals that closed, won or lost; null until one has. */
  winRate: number | null;
  /** Build price of open deals that have been quoted. */
  pipeline: number;
  /** The pipeline weighted by how likely each stage is to win. */
  weighted: number;
  wonValue: number;
  /** Monthly fees (hosting, retainers) on won deals. */
  wonMonthly: number;
  avgDaysToWin: number | null;
}

export interface SalesReport {
  reps: RepRow[];
  total: RepRow;
  funnel: Array<{ step: string; count: number }>;
  wonRecent: { days: number; count: number; value: number };
}

const UNASSIGNED = "Unassigned";

function repRow(owner: string, leads: Doc[]): RepRow {
  const won = leads.filter((l) => WON.has(String(l.stage)));
  const lost = leads.filter((l) => LOST.has(String(l.stage)));
  const open = leads.filter((l) => !WON.has(String(l.stage)) && !LOST.has(String(l.stage)) && !SHELVED.has(String(l.stage)));
  const days = won
    .map((l) => (day(l.wonAt) && day(l.contactedAt) ? daysBetween(day(l.contactedAt), day(l.wonAt)) : null))
    .filter((d): d is number => d !== null && d >= 0);
  const stage = (l: Doc) => String(l.stage || "Not contacted");
  return {
    owner,
    leads: leads.length,
    open: open.length,
    won: won.length,
    lost: lost.length,
    winRate: won.length + lost.length ? won.length / (won.length + lost.length) : null,
    pipeline: r2(open.reduce((s, l) => s + amount(l.price), 0)),
    weighted: r2(open.reduce((s, l) => s + amount(l.price) * (STAGE_ODDS[stage(l)] ?? 0), 0)),
    wonValue: r2(won.reduce((s, l) => s + amount(l.price), 0)),
    wonMonthly: r2(won.reduce((s, l) => s + amount(l.host), 0)),
    avgDaysToWin: days.length ? Math.round(days.reduce((s, d) => s + d, 0) / days.length) : null,
  };
}

export function salesReport(b: DeskBooks, today: string, recentDays = 90): SalesReport {
  const web = b.leads.filter((l) => l.kind !== "tender");
  const byOwner = new Map<string, Doc[]>();
  for (const l of web) {
    const o = typeof l.owner === "string" && l.owner.trim() ? l.owner.trim() : UNASSIGNED;
    byOwner.set(o, [...(byOwner.get(o) ?? []), l]);
  }
  const reps = [...byOwner.entries()]
    .map(([o, ls]) => repRow(o, ls))
    .sort((a, b) => b.wonValue - a.wonValue || b.weighted - a.weighted || a.owner.localeCompare(b.owner));

  const idx = (l: Doc) => STAGES.indexOf(String(l.stage || "Not contacted"));
  const proposed = new Set(b.proposals.filter((p) => p.sentAt || p.status === "Sent" || p.status === "Accepted").map((p) => String(p.lead)));
  const isWon = (l: Doc) => WON.has(String(l.stage));
  const funnel = [
    { step: "Leads", count: web.length },
    { step: "Contacted", count: web.filter((l) => isWon(l) || !!l.contactedAt || idx(l) >= 1).length },
    { step: "Replied", count: web.filter((l) => isWon(l) || idx(l) >= 2 || /respond|interest/i.test(String(l.resp || ""))).length },
    { step: "Proposal sent", count: web.filter((l) => isWon(l) || proposed.has(String(l.id)) || idx(l) >= 5).length },
    { step: "Won", count: web.filter(isWon).length },
  ];

  const since = addDays(today, -recentDays);
  const recent = web.filter((l) => isWon(l) && day(l.wonAt) >= since && day(l.wonAt) <= today);
  return {
    reps,
    total: repRow("Everyone", web),
    funnel,
    wonRecent: { days: recentDays, count: recent.length, value: r2(recent.reduce((s, l) => s + amount(l.price), 0)) },
  };
}

/* ---------------- getting paid ---------------- */

export const AGE_BANDS = ["Not due yet", "1 to 30 days late", "31 to 60 days late", "61 to 90 days late", "Over 90 days late"] as const;

export interface PaidReport {
  /** Days from the invoice date to payment, over invoices paid in the last year. */
  avgDays: number | null;
  medianDays: number | null;
  /** Share paid on or before the due date. */
  onTime: number | null;
  paidCount: number;
  outstanding: number;
  aged: Array<{ band: (typeof AGE_BANDS)[number]; amount: number; count: number }>;
  /** Clients who take longest, from the same paid invoices. */
  slowest: Array<{ client: string; avgDays: number; count: number }>;
  /** Invoices set to repeat every month: hosting and retainers. */
  monthlyRecurring: number;
}

export function paidReport(b: DeskBooks, today: string): PaidReport {
  const company = b.settings.find((s) => s.id === "invoicing") ?? {};
  const yearAgo = addDays(today, -365);
  const paid = b.invoices.filter((i) => i.status === "Paid" && day(i.issued) && day(i.paidAt) && day(i.paidAt) >= yearAgo);
  const days = paid.map((i) => Math.max(0, daysBetween(day(i.issued), day(i.paidAt))));
  const onTime = paid.filter((i) => day(i.due) && day(i.paidAt) <= day(i.due)).length;

  const aged = AGE_BANDS.map((band) => ({ band, amount: 0, count: 0 }));
  let outstanding = 0;
  for (const i of b.invoices.filter((x) => x.status === "Sent")) {
    const owed = invoiceDue(i, company);
    const late = day(i.due) ? daysBetween(day(i.due), today) : 0;
    const k = late <= 0 ? 0 : late <= 30 ? 1 : late <= 60 ? 2 : late <= 90 ? 3 : 4;
    aged[k].amount += owed;
    aged[k].count++;
    outstanding += owed;
  }

  const perClient = new Map<string, number[]>();
  paid.forEach((i, k) => {
    const c = cleanInvoice(i).client.name || "No name";
    perClient.set(c, [...(perClient.get(c) ?? []), days[k]]);
  });
  const slowest = [...perClient.entries()]
    .map(([client, ds]) => ({ client, avgDays: Math.round(ds.reduce((s, d) => s + d, 0) / ds.length), count: ds.length }))
    .sort((a, b) => b.avgDays - a.avgDays)
    .slice(0, 5);

  const monthlyRecurring = b.invoices
    .filter((i) => i.repeat === "monthly" && !i.from && i.status !== "Void")
    .reduce((s, i) => s + invoiceDue(i, company), 0);

  return {
    avgDays: days.length ? Math.round(days.reduce((s, d) => s + d, 0) / days.length) : null,
    medianDays: median(days),
    onTime: paid.length ? onTime / paid.length : null,
    paidCount: paid.length,
    outstanding: r2(outstanding),
    aged: aged.map((a) => ({ ...a, amount: r2(a.amount) })),
    slowest,
    monthlyRecurring: r2(monthlyRecurring),
  };
}

/* ---------------- payroll against money in ---------------- */

export interface PayrollMonth {
  month: string;
  moneyIn: number;
  payroll: number;
  /** True when payslips were made for the month; otherwise payroll is what the calendar plans. */
  fromPayslips: boolean;
  otherCosts: number;
  /** Payroll as a share of money in; null when nothing came in. */
  share: number | null;
}

export function payrollReport(b: DeskBooks, today: string, months = 6): PayrollMonth[] {
  const out: PayrollMonth[] = [];
  const [y, m] = today.slice(0, 7).split("-").map(Number);
  for (let k = months - 1; k >= 0; k--) {
    const dt = new Date(Date.UTC(y, m - 1 - k, 1));
    const ym = dt.toISOString().slice(0, 7);
    const end = ym === today.slice(0, 7) ? today : monthEnd(ym);
    const cal = moneyBetween(b.money, `${ym}-01`, end);
    const moneyIn = cal.filter((o) => o.amt > 0).reduce((s, o) => s + o.amt, 0);
    const salaryOut = -cal.filter((o) => o.amt < 0 && o.category === SALARIES).reduce((s, o) => s + o.amt, 0);
    const otherCosts = -cal.filter((o) => o.amt < 0 && o.category !== SALARIES).reduce((s, o) => s + o.amt, 0);
    const slips = b.payslips.filter((p) => p.period === ym);
    const fromPayslips = slips.length > 0;
    const payroll = fromPayslips ? slips.reduce((s, p) => s + payslipTotals(cleanPayslip(p)).cost, 0) : salaryOut;
    out.push({
      month: ym,
      moneyIn: r2(moneyIn),
      payroll: r2(payroll),
      fromPayslips,
      otherCosts: r2(otherCosts),
      share: moneyIn > 0 ? payroll / moneyIn : null,
    });
  }
  return out;
}

export interface DeskReports {
  today: string;
  cash: CashReport;
  sales: SalesReport;
  paid: PaidReport;
  payroll: PayrollMonth[];
}

export function deskReports(b: DeskBooks, today: string): DeskReports {
  return { today, cash: cashReport(b, today), sales: salesReport(b, today), paid: paidReport(b, today), payroll: payrollReport(b, today) };
}
