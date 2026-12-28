import { cleanCompany, cleanInvoice, invoiceTotals, type InvoiceCompany } from "@/lib/desk/invoice";
import { mutateDesk, readDeskCollections, readDeskItem } from "@/lib/desk/store";
import { getAppUrl } from "@/lib/utils/getAppUrl";
import { businessEmailsOf } from "@/lib/desk/business-emails";
import { isDeskOrg } from "@/lib/desk/access-client";
import { payToken } from "./pay-token";
import type { DeskWho } from "@/lib/desk/roles";
import type { InvoicePayProvider } from "./config";
import { pipelineFromSettings, pipeTools } from "@/lib/desk/pipeline";
import type { DeskOp } from "@/lib/desk/ops";
import { toDateKeyInZone } from "@/lib/utils/dates";
import { WORKSPACE_TIMEZONE } from "@/lib/utils/sast";

export { payToken, readPayToken } from "./pay-token";

/** Payments are recorded with an admin's reach: the provider, not a person, made the change. */
const SYSTEM: DeskWho = { role: "admin", user: null };

/* ------------------------------------------------------------------ */
/*  Paying an invoice online                                           */
/*                                                                     */
/*  Each invoice gets its own link, /pay/<org>.<invoice>.<signature>:  */
/*  printed on the invoice, put in its emails and reminders, and shown */
/*  as Pay online in the client portal, while the workspace has a      */
/*  provider chosen under Settings, Integrations. The signature (HMAC  */
/*  of the two ids) means a link cannot be made up for an invoice:     */
/*  only the server hands them out.                                    */
/*                                                                     */
/*  Opening it sends the client to PayFast or Yoco for what the        */
/*  invoice says is due, as saved: never an amount from the link.      */
/*  When the provider confirms the payment, markInvoicePaid does what  */
/*  marking it paid by hand does: the invoice is Paid, and the money   */
/*  is on the money calendar. The calendar entry has a fixed id per    */
/*  invoice, so a payment reported twice is recorded once.             */
/* ------------------------------------------------------------------ */

export const invoicePayUrl = (orgId: string, invoiceId: string) =>
  `${getAppUrl().replace(/\/+$/, "")}/pay/${payToken(orgId, invoiceId)}`;

/** The company as the invoice was sent (frozen on it), or as the settings stand. */
function companyOf(inv: Record<string, unknown>, settingsCompany: unknown): InvoiceCompany {
  return cleanCompany(inv.co && typeof inv.co === "object" ? inv.co : settingsCompany);
}

export interface PayableInvoice {
  id: string;
  number: string;
  /** What is due now, in rand. */
  amount: number;
  state: "payable" | "paid" | "closed";
  company: InvoiceCompany;
  client: { name: string; contact: string; email: string };
  raw: Record<string, unknown>;
}

export async function readPayableInvoice(orgId: string, invoiceId: string): Promise<PayableInvoice | null> {
  const [raw, cols] = await Promise.all([readDeskItem(orgId, "invoices", invoiceId), readDeskCollections(orgId, ["settings"])]);
  if (!raw) return null;
  const settingsCompany = cols.settings.find((s) => s.id === "invoicing") ?? {};
  const inv = cleanInvoice(raw);
  const company = companyOf(raw, settingsCompany);
  // The pay page is about money: it shows the workspace's accounts address.
  const { accounts } = businessEmailsOf(cols.settings, isDeskOrg(orgId));
  if (accounts) company.email = accounts;
  const amount = invoiceTotals(inv, company).due;
  const state = raw.status === "Paid" ? "paid" : raw.status === "Sent" && amount > 0 ? "payable" : "closed";
  return {
    id: invoiceId,
    number: inv.number,
    amount,
    state,
    company,
    client: { name: inv.client.name, contact: inv.client.contact, email: inv.client.email },
    raw,
  };
}

/** The money calendar's category for an invoice, as marking it paid by hand picks it. */
function categoryOf(raw: Record<string, unknown>): string {
  if (raw.kind === "deposit") return "Deposit";
  const lines = Array.isArray(raw.lines) ? (raw.lines as Record<string, unknown>[]) : [];
  return lines.length && lines.every((l) => l?.monthly) ? "Hosting fees" : "Website project";
}

const PROVIDER_NAME: Record<InvoicePayProvider, string> = { payfast: "PayFast", yoco: "Yoco" };

/**
 * Marks an invoice paid from a confirmed online payment. Returns false
 * when it was already paid or is not open for payment.
 */
export async function markInvoicePaid(
  orgId: string,
  invoiceId: string,
  p: { provider: InvoicePayProvider; reference: string; amount: number; method?: string; on?: string }
): Promise<boolean> {
  const inv = await readPayableInvoice(orgId, invoiceId);
  if (!inv || inv.state !== "payable") return false;
  // The day in South Africa: a payment just after midnight belongs to the new day (and month).
  const on = p.on || toDateKeyInZone(new Date(), WORKSPACE_TIMEZONE);
  const name = PROVIDER_NAME[p.provider];
  const moneyId = `m-pay-${invoiceId}`.slice(0, 80);
  const by = `${name} (online payment)`;
  const leadOps = await depositWinsLead(orgId, inv.raw, inv.number, name, on);
  await mutateDesk(
    orgId,
    [
      ...leadOps,
      {
        col: "money",
        id: moneyId,
        set: {
          type: "in",
          title: `${inv.client.name || "Client"}, ${inv.number}`,
          category: categoryOf(inv.raw),
          amount: Math.round(p.amount * 100) / 100,
          date: on,
          repeat: "none",
          end: null,
          how: p.method === "eft" ? "EFT" : "Card",
          who: null,
          planned: false,
          notes: `Invoice ${inv.number} paid online through ${name} (${p.reference})`,
          paid: [on],
        },
      },
      {
        col: "invoices",
        id: invoiceId,
        set: {
          status: "Paid",
          paidAt: on,
          money: moneyId,
          co: inv.raw.co && typeof inv.raw.co === "object" ? inv.raw.co : inv.company,
          paidOnline: { provider: p.provider, reference: p.reference, amount: p.amount, at: new Date().toISOString() },
        },
      },
    ],
    by,
    SYSTEM
  );
  return true;
}

/**
 * A deposit invoice paid online wins its lead, as marking it paid by hand on the desk does:
 * the lead moves to the pipeline's won stage (when it has not reached it, and was not parked or lost)
 * and its history says why.
 */
async function depositWinsLead(orgId: string, raw: Record<string, unknown>, number: string, provider: string, on: string): Promise<DeskOp[]> {
  const leadId = typeof raw.lead === "string" ? raw.lead : "";
  if (raw.kind !== "deposit" || !leadId) return [];
  const [lead, cols] = await Promise.all([readDeskItem(orgId, "leads", leadId), readDeskCollections(orgId, ["settings"])]);
  if (!lead) return [];
  const T = pipeTools(pipelineFromSettings(cols.settings, isDeskOrg(orgId)));
  const won = T.stageFor("won");
  if (!won || T.isWon(lead.stage) || !T.before(lead.stage, "won")) return [];
  return [
    {
      col: "leads",
      id: leadId,
      set: { stage: won, ...(lead.wonAt ? {} : { wonAt: on }) },
      push: { field: "log", item: { text: `Deposit invoice ${number} paid online through ${provider}: moved to ${won}` } },
    },
  ];
}

/** Yoco checkouts made for an invoice, so a return or webhook can be checked against them. */
export async function rememberCheckout(orgId: string, invoiceId: string, checkoutId: string): Promise<void> {
  const raw = await readDeskItem(orgId, "invoices", invoiceId);
  if (!raw) return;
  const before = Array.isArray(raw.checkouts) ? (raw.checkouts as string[]) : [];
  await mutateDesk(
    orgId,
    [{ col: "invoices", id: invoiceId, set: { checkouts: [...before.filter((x) => x !== checkoutId), checkoutId].slice(-10) } }],
    "Yoco (online payment)",
    SYSTEM
  );
}
