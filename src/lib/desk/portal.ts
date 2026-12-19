import { createHash, randomBytes } from "node:crypto";
import { cleanCompany, cleanInvoice, invoiceTotals, payLinkFor, rand, type InvoiceCompany } from "./invoice";
import type { DeskDoc, DeskOp } from "./ops";
import { defaultPipeline, pipeTools, type Pipeline } from "./pipeline";

/* ------------------------------------------------------------------ */
/*  The client portal: what a client sees, and what they may do        */
/*                                                                     */
/*  An Owner or executive shares one private link per client from the  */
/*  client's page on the desk (app/api/desk/portal). The client needs  */
/*  no account: the link is the key, so it is long and random, works   */
/*  for PORTAL_DAYS, and making a new one switches the old one off.    */
/*  Only a hash of it is looked up (portalLinks/{hash}); the link      */
/*  itself is kept sealed so the desk can show it again.               */
/*                                                                     */
/*  A client sees their own:                                           */
/*    invoices that were sent (never drafts or voided ones), with the  */
/*      online payment link and bank details for any still unpaid;     */
/*    proposals that were sent, and can accept one;                    */
/*    project progress and the next steps, when the work is set up;    */
/*  and can send the team a message, which lands on the lead.          */
/*                                                                     */
/*  This file holds no database code (portal.test.ts covers it).       */
/* ------------------------------------------------------------------ */

/** As lib/desk/respond: the stages after a won deal, and text trimmed of control characters. */
const txt = (v: unknown, n: number) =>
  String(v ?? "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b-\u001f]/g, "")
    .trim()
    .slice(0, n);

export const PORTAL_DAYS = 180;
export const PORTAL_TOKEN = /^[\w-]{43}$/;

export const newPortalToken = () => randomBytes(32).toString("base64url");
export const portalKey = (token: string) => createHash("sha256").update(`portal:${token}`).digest("hex");

export interface PortalInvoice {
  id: string;
  number: string;
  issued: string;
  due: string;
  amount: number;
  state: "Paid" | "Overdue" | "Due";
  paidAt: string;
  monthly: boolean;
  payLink: string;
}

export interface PortalProposal {
  id: string;
  date: string;
  once: number;
  monthly: number;
  lines: Array<{ name: string; amount: number; monthly: boolean }>;
  status: "Sent" | "Accepted" | "Declined" | "Expired";
  validUntil: string;
}

export interface PortalWork {
  name: string;
  done: number;
  total: number;
  pct: number;
  next: Array<{ title: string; due: string | null; doing: boolean }>;
}

export interface PortalView {
  client: string;
  contact: string;
  company: Pick<InvoiceCompany, "name" | "email" | "phone" | "web">;
  owner: string;
  invoices: PortalInvoice[];
  owed: number;
  bank: { bank: string; holder: string; account: string; branch: string; accType: string } | null;
  proposals: PortalProposal[];
  work: PortalWork | null;
  accepted: boolean;
}

type WorkSummary = { name?: unknown; done?: unknown; total?: unknown; next?: unknown } | null | undefined;

const r2 = (n: number) => Math.round(n * 100) / 100 || 0;
const dayOf = (v: unknown) => String(v ?? "").slice(0, 10);
const addDays = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);

/** Everything the portal page shows for one client, from the desk's records. */
export function portalView(o: {
  lead: DeskDoc;
  proposals: DeskDoc[];
  invoices: DeskDoc[];
  company: unknown;
  work: WorkSummary;
  today: string;
  /** The invoice's own Pay online link, while the workspace takes payments online (lib/payments/invoice-pay). */
  payUrl?: (invoiceId: string) => string;
  /** The workspace's pipeline, which says which stage means "quote accepted". */
  pipe?: Pipeline;
}): PortalView {
  const { lead, today } = o;
  const id = String(lead.id);
  const co = cleanCompany(o.company);

  const invoices: PortalInvoice[] = o.invoices
    .filter((v) => v.lead === id && (v.status === "Sent" || v.status === "Paid"))
    .map((v) => {
      const inv = cleanInvoice(v);
      const vco = cleanCompany(v.co && typeof v.co === "object" ? v.co : o.company);
      const t = invoiceTotals(inv, vco);
      const paid = v.status === "Paid";
      return {
        id: String(v.id),
        number: inv.number,
        issued: inv.issued,
        due: inv.due,
        amount: t.due,
        state: paid ? "Paid" : inv.due && inv.due < today ? "Overdue" : "Due",
        paidAt: paid ? dayOf(v.paidAt) : "",
        monthly: v.repeat === "monthly",
        payLink: paid ? "" : o.payUrl ? o.payUrl(String(v.id)) : payLinkFor(vco, inv.number, t.due),
      } as PortalInvoice;
    })
    .sort((a, b) => b.issued.localeCompare(a.issued) || b.number.localeCompare(a.number));
  const owed = r2(invoices.filter((v) => v.state !== "Paid").reduce((s, v) => s + v.amount, 0));

  const proposals: PortalProposal[] = o.proposals
    .filter((p) => p.lead === id && (p.sentAt || ["Sent", "Accepted", "Declined"].includes(String(p.status))))
    .map((p) => {
      const date = dayOf(p.sentAt || p.updatedAt);
      const valid = Number(p.valid) > 0 ? Math.min(365, Number(p.valid)) : 30;
      const validUntil = date ? addDays(date, valid) : "";
      const st = String(p.status);
      const status = st === "Accepted" || st === "Declined" ? st : validUntil && validUntil < today ? "Expired" : "Sent";
      const lines = (Array.isArray(p.lines) ? p.lines : [])
        .map((x) => x as Record<string, unknown>)
        .map((x) => ({ name: txt(x.n, 160) || "Item", amount: r2(Number(x.amt) || 0), monthly: Boolean(x.mo) }));
      return { id: String(p.id), date, once: r2(Number(p.once) || 0), monthly: r2(Number(p.monthly) || 0), lines, status, validUntil } as PortalProposal;
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  let work: PortalWork | null = null;
  if (o.work && Number(o.work.total) >= 0) {
    const total = Number(o.work.total) || 0;
    const done = Number(o.work.done) || 0;
    const next = (Array.isArray(o.work.next) ? o.work.next : []).slice(0, 5).map((x) => {
      const t = x as Record<string, unknown>;
      return { title: txt(t.title, 160), due: typeof t.due === "string" ? t.due : null, doing: Boolean(t.doing) };
    });
    work = { name: txt(o.work.name, 120), done, total, pct: total ? Math.round((done / total) * 100) : 0, next };
  }

  return {
    client: txt(lead.name, 120),
    contact: txt(String(lead.dm || "").replace(/\s*\(.*\)\s*$/, "").replace(/^Not named.*/, ""), 80).split(" ")[0],
    company: { name: co.name || "Your supplier", email: co.email, phone: co.phone, web: co.web },
    owner: txt(lead.owner, 80),
    invoices,
    owed,
    bank: owed > 0 && co.account ? { bank: co.bank, holder: co.holder, account: co.account, branch: co.branch, accType: co.accType } : null,
    proposals,
    work,
    accepted: pipeTools(o.pipe ?? defaultPipeline(false)).reached(lead.stage, "accepted"),
  };
}

/** A message from the client, or why it cannot be sent. */
export function cleanPortalMessage(b: Record<string, unknown>): { name: string; text: string } | { error: string } {
  const name = txt(b.name, 80);
  const text = txt(b.message, 2000);
  if (name.length < 2) return { error: "Please add your name" };
  if (text.length < 2) return { error: "Please write your message" };
  return { name, text };
}

/** What accepting a proposal on the portal changes on the desk. */
export function portalAcceptOps(lead: DeskDoc, p: PortalProposal, name: string, today: string, pipe: Pipeline = defaultPipeline(false)): DeskOp[] {
  const id = String(lead.id);
  const T = pipeTools(pipe);
  const accepted = T.stageFor("accepted");
  const early = !T.reached(lead.stage, "accepted") && !!accepted;
  const money = `${rand(p.once)} once-off${p.monthly ? ` and ${rand(p.monthly)} a month` : ""}`;
  return [
    {
      col: "leads",
      id,
      set: {
        ...(early ? { stage: accepted } : {}),
        resp: "Interested",
        respAt: today,
        next: today,
        accepted: { name, at: new Date().toISOString(), proposal: p.id, extras: [], once: p.once, monthly: p.monthly, via: "portal" },
      },
      push: { field: "log", item: { text: `Proposal accepted on the client portal by ${name}: ${money}. Send the deposit invoice.`, web: true, portal: true } },
    },
    { col: "proposals", id: p.id, set: { status: "Accepted", resp: "Accepted", respAt: today } },
  ];
}
