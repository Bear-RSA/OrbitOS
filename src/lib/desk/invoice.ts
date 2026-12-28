/* ------------------------------------------------------------------ */
/*  Invoices                                                           */
/*                                                                     */
/*  One template for both the desk's preview and the PDF that goes to  */
/*  the client, so what the team checks is what the client receives.  */
/*                                                                     */
/*  The desk sends data, never markup: every value is cleaned here and */
/*  escaped on the way into the page. The page loads nothing (a CSP of */
/*  default-src 'none'; the logo is inlined), so the browser that     */
/*  prints it reaches nothing.                                         */
/*                                                                     */
/*  VAT is added only when the company's VAT number is filled in, and  */
/*  only then is the document titled a tax invoice: a business that is */
/*  not registered for VAT may not issue one.                          */
/* ------------------------------------------------------------------ */

import { cleanBrand, footerFor, paperTheme, type PaperLook, type PaperTheme } from "./paper-look";

export const VAT_RATE = 0.15;

export type InvoiceKind = "full" | "deposit" | "balance";

export type InvoiceLine = {
  name: string;
  detail: string;
  qty: number;
  price: number;
  /** Billed every month (hosting, retainers). Shown as such; counted once on this invoice. */
  monthly: boolean;
};

export type Invoice = {
  number: string;
  kind: InvoiceKind;
  /** The share of the total a deposit invoice asks for, and a balance invoice deducts. */
  pct: number;
  issued: string;
  due: string;
  client: { name: string; contact: string; email: string; phone: string; address: string; vat: string };
  lines: InvoiceLine[];
  notes: string;
};

export type InvoiceCompany = {
  name: string;
  address: string;
  reg: string;
  vat: string;
  email: string;
  phone: string;
  web: string;
  bank: string;
  holder: string;
  account: string;
  branch: string;
  accType: string;
  /** The company's own online payment page, https only. `{number}` and `{amount}` are filled in per invoice. */
  payLink: string;
  /** The company's logo, colours and footer lines (Settings, Branding). Read from the settings, never from a snapshot. */
  look?: PaperLook;
};

/** The company's payment page for one invoice, with `{number}` and `{amount}` filled in. */
export function payLinkFor(co: Pick<InvoiceCompany, "payLink">, number: string, amount: number): string {
  if (!co.payLink) return "";
  return co.payLink.replace(/\{number\}/g, encodeURIComponent(number)).replace(/\{amount\}/g, amount.toFixed(2));
}

/** An https link, or "" for anything else: it is printed on invoices and put in emails. */
export function cleanPayLink(v: unknown): string {
  const s = str(v, 400);
  try {
    const u = new URL(s.replace(/\{(number|amount)\}/g, "x"));
    return u.protocol === "https:" && u.hostname.includes(".") ? s : "";
  } catch {
    return "";
  }
}

export const str = (v: unknown, max = 200) => String(v ?? "").replace(/\r/g, "").trim().slice(0, max);
export const num = (v: unknown, min: number, max: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
};
export const date = (v: unknown) => (/^\d{4}-\d\d-\d\d$/.test(String(v)) ? String(v) : "");

export function cleanInvoice(raw: unknown): Invoice {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const c = (r.client && typeof r.client === "object" ? r.client : {}) as Record<string, unknown>;
  const kind: InvoiceKind = r.kind === "deposit" || r.kind === "balance" ? r.kind : "full";
  const lines = (Array.isArray(r.lines) ? r.lines : []).slice(0, 40).map((x) => {
    const l = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
    return {
      name: str(l.name, 120),
      detail: str(l.detail, 300),
      qty: Math.round(num(l.qty, 0, 9999) * 100) / 100,
      price: Math.round(num(l.price, -10_000_000, 10_000_000) * 100) / 100,
      monthly: l.monthly === true,
    };
  }).filter((l) => l.name && l.qty > 0);
  return {
    number: str(r.number, 40),
    kind,
    pct: kind === "full" ? 100 : Math.round(num(r.pct ?? 50, 1, 99)),
    issued: date(r.issued),
    due: date(r.due),
    client: {
      name: str(c.name, 160),
      contact: str(c.contact, 120),
      email: str(c.email, 200),
      phone: str(c.phone, 60),
      address: str(c.address, 400),
      vat: str(c.vat, 40),
    },
    lines,
    notes: str(r.notes, 1500),
  };
}

/**
 * The company details for a paper. `look` is the workspace's branding as it
 * stands now: it is not copied onto sent invoices, so a new logo shows on
 * every paper drawn from then on.
 */
export function cleanCompany(raw: unknown, look?: PaperLook): InvoiceCompany {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    name: str(r.name, 160),
    address: str(r.address, 400),
    reg: str(r.reg, 60),
    vat: str(r.vat, 40),
    email: str(r.email, 200),
    phone: str(r.phone, 60),
    web: str(r.web, 120),
    bank: str(r.bank, 80),
    holder: str(r.holder, 120),
    account: str(r.account, 40),
    branch: str(r.branch, 20),
    accType: str(r.accType, 40),
    payLink: cleanPayLink(r.payLink),
    look: look ?? { brand: cleanBrand(null), logo: "", saved: false },
  };
}

/** The company's name or logo, for the top of a paper. */
export function paperMark(co: InvoiceCompany, th: PaperTheme): string {
  return th.logo ? `<img class="logo" src="${th.logo}" alt="${esc(co.name)}">` : `<b>${esc(co.name)}</b>`;
}

/** The CSP every paper carries: nothing is fetched, the logo is inline. */
export const PAPER_CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">`;

/** What stops an invoice going to a client: nothing to bill, nobody to bill, or nowhere to pay. */
export function invoiceProblems(inv: Invoice, co: InvoiceCompany): string[] {
  const p: string[] = [];
  if (!inv.client.name) p.push("Add the client's name");
  if (!inv.lines.length) p.push("Tick at least one item to invoice");
  if (!inv.number) p.push("The invoice needs a number");
  if (!co.bank || !co.account || !co.branch) p.push("Add your banking details under Invoice settings");
  return p;
}

/**
 * Rounded to the cent at each step, as printed: each line, then VAT, the total and the deposit. The balance
 * is the total less the deposit as printed, so a deposit and its balance always add up to the total.
 */
export function invoiceTotals(inv: Invoice, co: InvoiceCompany) {
  const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
  const sub = r2(inv.lines.reduce((s, l) => s + r2(l.qty * l.price), 0));
  const vat = co.vat ? r2(sub * VAT_RATE) : 0;
  const total = r2(sub + vat);
  const share = r2(total * (inv.pct / 100));
  const due = inv.kind === "deposit" ? share : inv.kind === "balance" ? r2(total - share) : total;
  return { sub, vat, total, share, due, monthly: inv.lines.some((l) => l.monthly) };
}

export const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
export const br = (s: string) => esc(s).replace(/\n/g, "<br>");
export const rand = (n: number) =>
  (n < 0 ? "-R" : "R") + Math.abs(n).toLocaleString("en-ZA", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\s/g, " ");
export const longDate = (d: string) => {
  if (!d) return "";
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString("en-ZA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
};

/** The invoice as a self-contained A4 page. */
export function invoiceHtml(inv: Invoice, co: InvoiceCompany): string {
  const t = invoiceTotals(inv, co);
  const title = co.vat ? "Tax invoice" : "Invoice";
  const kindLine =
    inv.kind === "deposit" ? `Deposit invoice: ${inv.pct}% of the total below`
    : inv.kind === "balance" ? `Balance invoice: the total below, less the ${inv.pct}% deposit`
    : "";
  const fromLines = [co.address && br(co.address), co.reg && `Reg. no. ${esc(co.reg)}`, co.vat && `VAT no. ${esc(co.vat)}`, co.email && esc(co.email), co.phone && esc(co.phone), co.web && esc(co.web)].filter(Boolean);
  const toLines = [inv.client.contact && `Attention: ${esc(inv.client.contact)}`, inv.client.address && br(inv.client.address), inv.client.vat && `VAT no. ${esc(inv.client.vat)}`, inv.client.email && esc(inv.client.email), inv.client.phone && esc(inv.client.phone)].filter(Boolean);
  const bank = [["Bank", co.bank], ["Account holder", co.holder || co.name], ["Account number", co.account], ["Branch code", co.branch], ["Account type", co.accType], ["Reference", inv.number]].filter(([, v]) => v);
  const link = payLinkFor(co, inv.number, t.due);
  const rows = inv.lines.map((l) => `<tr><td><b>${esc(l.name)}</b>${l.detail ? `<span>${esc(l.detail)}</span>` : ""}${l.monthly ? `<span>Billed monthly</span>` : ""}</td><td class="n">${esc(String(l.qty))}</td><td class="n">${rand(l.price)}</td><td class="n">${rand(l.qty * l.price)}</td></tr>`).join("");
  const sums = [
    ["Subtotal", rand(t.sub)],
    ...(co.vat ? [[`VAT at ${VAT_RATE * 100}%`, rand(t.vat)]] : []),
    ["Total", rand(t.total)],
    ...(inv.kind === "deposit" ? [[`Deposit, ${inv.pct}%`, rand(t.share)]] : []),
    ...(inv.kind === "balance" ? [[`Less deposit, ${inv.pct}%`, rand(-t.share)]] : []),
  ];
  const T = paperTheme(co.look);
  const H = T.head;
  return `<!DOCTYPE html><html lang="en-ZA"><head><meta charset="utf-8">
${PAPER_CSP}
<title>${esc(title)} ${esc(inv.number)}</title>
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
.main{flex:1;display:flex;flex-direction:column;gap:9mm;padding:10mm 18mm 14mm}
.kind{margin:0;padding:9px 12px;border-radius:8px;border-left:3px solid ${T.accent};background:${T.wash};font-size:12px;color:${T.ink}}
.to small{font-size:10.5px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:${T.accent}}
.to b{display:block;font-size:15px;font-weight:600;margin-top:2px}
.to p{margin:4px 0 0;color:${T.muted};font-size:12px}
table{width:100%;border-collapse:collapse}
th{font-size:10.5px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:${T.accent};text-align:left;padding:0 0 8px;border-bottom:2px solid ${T.accent}}
td{padding:11px 0;border-bottom:1px solid ${T.line};vertical-align:top}
td span{display:block;font-size:11.5px;color:${T.muted};margin-top:2px}
.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;padding-left:12px}
th.n{padding-left:12px}
.sum{margin-left:auto;width:78mm;display:grid;gap:6px;font-variant-numeric:tabular-nums}
.sum div{display:flex;justify-content:space-between;gap:12px}
.sum .due{margin-top:6px;padding:12px 14px;border-radius:10px;background:${T.strong.bg};color:${T.strong.fg};font-size:15px;font-weight:600;border-left:4px solid ${T.strong.edge}}
.sum .due span:last-child{color:${T.strong.figure}}
.pay{display:grid;grid-template-columns:1fr 1fr;gap:10mm;margin-top:auto}
.pay h2{margin:0 0 6px;font-size:13px;font-weight:600;color:${T.accent}}
.pay dl{display:grid;grid-template-columns:auto 1fr;gap:3px 12px;margin:0;font-size:12px}
.pay dt{color:${T.muted}}.pay dd{margin:0}
.pay p{margin:0;font-size:12px;color:${T.ink}}
.pay .online{margin-top:10px}.pay .online a{color:${T.accent};font-weight:600;word-break:break-all}
footer{font-size:11px;color:${T.muted};border-top:2px solid ${H.rule};padding-top:4mm;white-space:pre-line}
</style></head><body><div class="pg">
<header><div class="co">${paperMark(co, T)}${fromLines.length ? `<p>${fromLines.join("<br>")}</p>` : ""}</div>
<div class="doc"><h1>${esc(title)}</h1><dl><dt>Number</dt><dd>${esc(inv.number)}</dd><dt>Date</dt><dd>${esc(longDate(inv.issued))}</dd>${inv.due ? `<dt>Due</dt><dd>${esc(longDate(inv.due))}</dd>` : ""}</dl></div></header>
<div class="main">
<div class="to"><small>Bill to</small><b>${esc(inv.client.name)}</b>${toLines.length ? `<p>${toLines.join("<br>")}</p>` : ""}</div>
${kindLine ? `<p class="kind">${esc(kindLine)}</p>` : ""}
<table><thead><tr><th>Description</th><th class="n">Qty</th><th class="n">Unit price</th><th class="n">Amount</th></tr></thead><tbody>${rows}</tbody></table>
<div class="sum">${sums.map(([a, b]) => `<div><span>${esc(a)}</span><span>${b}</span></div>`).join("")}<div class="due"><span>Amount due</span><span>${rand(t.due)}</span></div></div>
<div class="pay"><div><h2>How to pay</h2>${bank.length ? `<dl>${bank.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join("")}</dl>` : `<p>Banking details to follow.</p>`}${link ? `<p class="online">Or pay online: <a href="${esc(link)}">${esc(link)}</a></p>` : ""}</div>
<div>${inv.notes ? `<h2>Notes</h2><p>${br(inv.notes)}</p>` : ""}</div></div>
<footer>${esc(footerFor(co.look, "invoice"))}</footer>
</div></div></body></html>`;
}
