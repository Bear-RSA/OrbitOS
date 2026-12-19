import { br, date, esc, longDate, num, PAPER_CSP, paperMark, rand, str, type InvoiceCompany } from "./invoice";
import { footerFor, paperTheme } from "./paper-look";

/* ------------------------------------------------------------------ */
/*  Receipts                                                           */
/*                                                                     */
/*  Proof of payment for a client: what was paid, when, how, and for   */
/*  which invoice. The same template draws the desk's preview and the  */
/*  PDF the client gets, cleaned and escaped like the invoice.         */
/* ------------------------------------------------------------------ */

export const RECEIPT_METHODS = ["EFT", "Card", "Cash", "PayFast", "Other"] as const;

export type Receipt = {
  number: string;
  date: string;
  client: { name: string; contact: string; email: string; phone: string; address: string };
  amount: number;
  method: string;
  /** The payer's reference on the transfer, if any. */
  reference: string;
  /** What the payment was for. */
  forText: string;
  /** The invoice this settles, if any. */
  invoiceNumber: string;
  notes: string;
};

export function cleanReceipt(raw: unknown): Receipt {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const c = (r.client && typeof r.client === "object" ? r.client : {}) as Record<string, unknown>;
  const method = str(r.method, 30);
  return {
    number: str(r.number, 40),
    date: date(r.date),
    client: {
      name: str(c.name, 160),
      contact: str(c.contact, 120),
      email: str(c.email, 200),
      phone: str(c.phone, 60),
      address: str(c.address, 400),
    },
    amount: Math.round(num(r.amount, 0, 100_000_000) * 100) / 100,
    method: (RECEIPT_METHODS as readonly string[]).includes(method) ? method : "EFT",
    reference: str(r.reference, 80),
    forText: str(r.forText, 300),
    invoiceNumber: str(r.invoiceNumber, 40),
    notes: str(r.notes, 1000),
  };
}

export function receiptProblems(r: Receipt): string[] {
  const out: string[] = [];
  if (!r.client.name) out.push("Add who paid");
  if (!r.amount) out.push("Add the amount received");
  if (!r.date) out.push("Add the date it was received");
  if (!r.number) out.push("The receipt needs a number");
  return out;
}

/** The receipt as a self-contained A4 page. */
export function receiptHtml(r: Receipt, co: InvoiceCompany): string {
  const fromLines = [co.address && br(co.address), co.reg && `Reg. no. ${esc(co.reg)}`, co.vat && `VAT no. ${esc(co.vat)}`, co.email && esc(co.email), co.phone && esc(co.phone), co.web && esc(co.web)].filter(Boolean);
  const toLines = [r.client.contact && `Attention: ${esc(r.client.contact)}`, r.client.address && br(r.client.address), r.client.email && esc(r.client.email), r.client.phone && esc(r.client.phone)].filter(Boolean);
  const facts = [
    ["Paid by", r.method],
    ["Their reference", r.reference],
    ["For invoice", r.invoiceNumber],
    ["For", r.forText],
  ].filter(([, v]) => v);
  const T = paperTheme(co.name, co.look);
  const H = T.head;
  return `<!DOCTYPE html><html lang="en-ZA"><head><meta charset="utf-8">
${PAPER_CSP}
<title>Receipt ${esc(r.number)}</title>
<style>
@page{size:A4;margin:0}
*{box-sizing:border-box}
html{background:#fff}
body{margin:0;font:13px/1.55 ${T.font};color:${T.ink};-webkit-print-color-adjust:exact;print-color-adjust:exact}
.pg{width:210mm;min-height:297mm;display:flex;flex-direction:column}
header{display:flex;justify-content:space-between;align-items:flex-start;gap:12mm;padding:13mm 18mm 9mm;background:${H.bg};color:${H.fg};border-bottom:3px solid ${H.rule}}
.co .logo{display:block;max-width:64mm;max-height:24mm;width:auto;height:auto;margin:-2mm 0 0 0}
.co b{display:block;font-size:20px;font-weight:600;letter-spacing:-.01em}
.co p{margin:6px 0 0;color:${H.dim};font-size:11.5px}
.doc{text-align:right}
.doc h1{margin:0;font-size:30px;font-weight:300;letter-spacing:-.02em;color:${H.fg}}
.doc dl{display:grid;grid-template-columns:auto auto;gap:3px 14px;margin:10px 0 0;font-size:12px}
.doc dt{color:${H.label}}.doc dd{margin:0;font-weight:500;text-align:right;color:${H.fg}}
.main{flex:1;display:flex;flex-direction:column;gap:10mm;padding:10mm 18mm 14mm}
.to small{font-size:10.5px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:${T.accent}}
.to b{display:block;font-size:15px;font-weight:600;margin-top:2px}
.to p{margin:4px 0 0;color:${T.muted};font-size:12px}
.amt{display:flex;justify-content:space-between;align-items:center;padding:18px 20px;border-radius:12px;background:${T.strong.bg};color:${T.strong.fg};border-left:4px solid ${T.strong.edge};font-variant-numeric:tabular-nums}
.amt span{font-size:14px}.amt b{font-size:26px;font-weight:600;color:${T.strong.figure}}
.facts{display:grid;grid-template-columns:auto 1fr;gap:6px 16px;margin:0;font-size:13px}
.facts dt{color:${T.muted}}.facts dd{margin:0}
.notes h2{margin:0 0 6px;font-size:13px;font-weight:600;color:${T.accent}}.notes p{margin:0;font-size:12px;color:${T.ink}}
footer{margin-top:auto;font-size:11px;color:${T.muted};border-top:2px solid ${H.rule};padding-top:4mm;white-space:pre-line}
</style></head><body><div class="pg">
<header><div class="co">${paperMark(co, T)}${fromLines.length ? `<p>${fromLines.join("<br>")}</p>` : ""}</div>
<div class="doc"><h1>Receipt</h1><dl><dt>Number</dt><dd>${esc(r.number)}</dd><dt>Date received</dt><dd>${esc(longDate(r.date))}</dd></dl></div></header>
<div class="main">
<div class="to"><small>Received from</small><b>${esc(r.client.name)}</b>${toLines.length ? `<p>${toLines.join("<br>")}</p>` : ""}</div>
<div class="amt"><span>Amount received</span><b>${rand(r.amount)}</b></div>
${facts.length ? `<dl class="facts">${facts.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join("")}</dl>` : ""}
${r.notes ? `<div class="notes"><h2>Notes</h2><p>${br(r.notes)}</p></div>` : ""}
<footer>${esc(footerFor(co.look, "receipt"))}</footer>
</div></div></body></html>`;
}
