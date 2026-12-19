import { br, date, esc, longDate, num, PAPER_CSP, paperMark, rand, str, type InvoiceCompany } from "./invoice";
import { footerFor, paperTheme } from "./paper-look";

/* ------------------------------------------------------------------ */
/*  Salaries and payslips                                              */
/*                                                                     */
/*  One template for the desk's preview and the PDF the employee gets. */
/*  PAYE is entered by whoever runs payroll, from SARS's tables or     */
/*  their accountant: the tables change every March, and a wrong       */
/*  figure worked out here would be worse than none. UIF is worked     */
/*  out: 1% from the employee and 1% from the employer, on pay up to   */
/*  the ceiling.                                                       */
/* ------------------------------------------------------------------ */

/** UIF: 1% each from employee and employer. */
export const UIF_RATE = 0.01;
/** Monthly earnings UIF is charged on, at most (Department of Employment and Labour, from 1 June 2021). */
export const UIF_CEILING = 17712;

export type PayLine = { name: string; amount: number };

export type Payslip = {
  number: string;
  /** The month paid for, YYYY-MM. */
  period: string;
  payDate: string;
  employee: {
    name: string;
    role: string;
    empNo: string;
    taxNo: string;
    email: string;
    bank: string;
    account: string;
  };
  /** Basic monthly salary, before anything is added or taken off. */
  gross: number;
  /** Overtime, commission, bonuses, allowances. */
  additions: PayLine[];
  paye: number;
  uif: boolean;
  /** Anything else taken off: medical aid, pension, loans. */
  deductions: PayLine[];
  notes: string;
};

const r2 = (n: number) => Math.round(n * 100) / 100;

const lines = (v: unknown): PayLine[] =>
  (Array.isArray(v) ? v : [])
    .slice(0, 20)
    .map((x) => {
      const l = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
      return { name: str(l.name, 80), amount: r2(num(l.amount, 0, 10_000_000)) };
    })
    .filter((l) => l.name && l.amount > 0);

export function cleanPayslip(raw: unknown): Payslip {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const e = (r.employee && typeof r.employee === "object" ? r.employee : {}) as Record<string, unknown>;
  return {
    number: str(r.number, 40),
    period: /^\d{4}-\d\d$/.test(String(r.period)) ? String(r.period) : "",
    payDate: date(r.payDate),
    employee: {
      name: str(e.name, 120),
      role: str(e.role, 120),
      empNo: str(e.empNo, 40),
      taxNo: str(e.taxNo, 40),
      email: str(e.email, 200),
      bank: str(e.bank, 80),
      account: str(e.account, 40),
    },
    gross: r2(num(r.gross, 0, 10_000_000)),
    additions: lines(r.additions),
    paye: r2(num(r.paye, 0, 10_000_000)),
    uif: r.uif !== false,
    deductions: lines(r.deductions),
    notes: str(r.notes, 1000),
  };
}

/** Earnings, what comes off, what the employee is paid, and what they cost the business. */
export function payslipTotals(p: Payslip) {
  const earnings = p.gross + p.additions.reduce((s, l) => s + l.amount, 0);
  const uifBase = Math.min(earnings, UIF_CEILING);
  const uifEmployee = p.uif ? uifBase * UIF_RATE : 0;
  const uifEmployer = p.uif ? uifBase * UIF_RATE : 0;
  const other = p.deductions.reduce((s, l) => s + l.amount, 0);
  const deducted = p.paye + uifEmployee + other;
  return {
    earnings: r2(earnings),
    uifEmployee: r2(uifEmployee),
    uifEmployer: r2(uifEmployer),
    deducted: r2(deducted),
    net: r2(earnings - deducted),
    cost: r2(earnings + uifEmployer),
  };
}

export function payslipProblems(p: Payslip): string[] {
  const out: string[] = [];
  if (!p.employee.name) out.push("Add the employee's name");
  if (!p.gross) out.push("Add the monthly salary");
  if (!p.period) out.push("Pick the month this pays for");
  if (!p.number) out.push("The payslip needs a number");
  if (payslipTotals(p).net < 0) out.push("More is deducted than is earned");
  return out;
}

const monthName = (ym: string) => {
  if (!ym) return "";
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-ZA", { month: "long", year: "numeric", timeZone: "UTC" });
};

/** The payslip as a self-contained A4 page. */
export function payslipHtml(p: Payslip, co: InvoiceCompany): string {
  const t = payslipTotals(p);
  const e = p.employee;
  const fromLines = [co.address && br(co.address), co.reg && `Reg. no. ${esc(co.reg)}`, co.email && esc(co.email), co.phone && esc(co.phone)].filter(Boolean);
  const who = [["Employee", e.name], ["Position", e.role], ["Employee no.", e.empNo], ["Tax no.", e.taxNo]].filter(([, v]) => v);
  const paid = [["Bank", e.bank], ["Account", e.account ? `••••${e.account.slice(-4)}` : ""]].filter(([, v]) => v);
  const earn: [string, number][] = [["Basic salary", p.gross], ...p.additions.map((l): [string, number] => [l.name, l.amount])];
  const off: [string, number][] = [
    ["PAYE (income tax)", p.paye],
    ...(p.uif ? [["UIF, employee 1%", t.uifEmployee] as [string, number]] : []),
    ...p.deductions.map((l): [string, number] => [l.name, l.amount]),
  ];
  const table = (head: string, rows: [string, number][], total: string, sum: number) =>
    `<table><thead><tr><th>${esc(head)}</th><th class="n">Amount</th></tr></thead><tbody>${rows
      .map(([a, b]) => `<tr><td>${esc(a)}</td><td class="n">${rand(b)}</td></tr>`)
      .join("")}<tr class="tot"><td>${esc(total)}</td><td class="n">${rand(sum)}</td></tr></tbody></table>`;
  const T = paperTheme(co.name, co.look);
  const H = T.head;
  return `<!DOCTYPE html><html lang="en-ZA"><head><meta charset="utf-8">
${PAPER_CSP}
<title>Payslip ${esc(p.number)}</title>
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
dl{display:grid;grid-template-columns:auto auto;gap:3px 14px;margin:10px 0 0;font-size:12px}
dd{margin:0;font-weight:500}
.doc dt{color:${H.label}}.doc dd{text-align:right;color:${H.fg}}
.main{flex:1;display:flex;flex-direction:column;gap:9mm;padding:10mm 18mm 14mm}
.who{display:grid;grid-template-columns:1fr 1fr;gap:10mm;padding:12px 14px;border-radius:10px;background:${T.wash};border-left:3px solid ${T.accent}}
.who dl{margin:0;grid-template-columns:auto 1fr}.who dt{color:${T.muted}}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:10mm;align-items:start}
table{width:100%;border-collapse:collapse}
th{font-size:10.5px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:${T.accent};text-align:left;padding:0 0 8px;border-bottom:2px solid ${T.accent}}
td{padding:9px 0;border-bottom:1px solid ${T.line}}
.tot td{font-weight:600;border-bottom:0}
.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;padding-left:12px}
.net{display:flex;justify-content:space-between;padding:14px 16px;border-radius:10px;background:${T.strong.bg};color:${T.strong.fg};border-left:4px solid ${T.strong.edge};font-size:17px;font-weight:600;font-variant-numeric:tabular-nums}
.net span:last-child{color:${T.strong.figure}}
.er{margin:0;font-size:12px;color:${T.muted}}
.notes h2{margin:0 0 6px;font-size:13px;font-weight:600;color:${T.accent}}.notes p{margin:0;font-size:12px;color:${T.ink}}
footer{margin-top:auto;font-size:11px;color:${T.muted};border-top:2px solid ${H.rule};padding-top:4mm;white-space:pre-line}
</style></head><body><div class="pg">
<header><div class="co">${paperMark(co, T)}${fromLines.length ? `<p>${fromLines.join("<br>")}</p>` : ""}</div>
<div class="doc"><h1>Payslip</h1><dl><dt>Number</dt><dd>${esc(p.number)}</dd><dt>Pay period</dt><dd>${esc(monthName(p.period))}</dd>${p.payDate ? `<dt>Paid on</dt><dd>${esc(longDate(p.payDate))}</dd>` : ""}</dl></div></header>
<div class="main">
<div class="who"><dl>${who.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join("")}</dl>${paid.length ? `<dl>${paid.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join("")}</dl>` : "<div></div>"}</div>
<div class="cols">${table("Earnings", earn, "Total earnings", t.earnings)}${table("Deductions", off, "Total deductions", t.deducted)}</div>
<div class="net"><span>Net pay</span><span>${rand(t.net)}</span></div>
${p.uif ? `<p class="er">Employer contributions, not deducted from your pay: UIF ${rand(t.uifEmployer)}.</p>` : ""}
${p.notes ? `<div class="notes"><h2>Notes</h2><p>${br(p.notes)}</p></div>` : ""}
<footer>${esc(footerFor(co.look, "payslip"))}</footer>
</div></div></body></html>`;
}
