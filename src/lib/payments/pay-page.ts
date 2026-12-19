import { esc, rand, type InvoiceCompany } from "@/lib/desk/invoice";

/* ------------------------------------------------------------------ */
/*  The page a client lands on from an invoice's Pay online link       */
/*  (app/pay/[token]). One self-contained page: every value escaped,   */
/*  the only script carries the request's nonce, nothing loaded from   */
/*  anywhere else. For PayFast it carries the signed checkout form,    */
/*  sent on by itself, with a button for when scripts are off.         */
/* ------------------------------------------------------------------ */

export type PayPageKind = "redirect-form" | "paid" | "confirming" | "cancelled" | "closed" | "unavailable" | "invalid" | "error";

export interface PayPage {
  kind: PayPageKind;
  company?: InvoiceCompany;
  number?: string;
  amount?: number;
  /** For "redirect-form": where to post, and the signed fields. */
  form?: { action: string; fields: [string, string][]; provider: string };
  /** For "cancelled" and "error": the link that tries again. */
  retry?: string;
  message?: string;
}

const CSS = `*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#021b20;color:#e8fbfc;font:15px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:24px}
main{width:100%;max-width:440px;background:#06272d;border:1px solid #0b3a42;border-top:3px solid #00f7ff;border-radius:14px;padding:28px}
h1{font-size:20px;font-weight:600;margin:0 0 6px}p{margin:8px 0;color:#b9d8dc}.amt{font-size:30px;color:#00f7ff;font-weight:600;margin:14px 0 4px}
.btn{display:inline-block;margin-top:16px;background:#00f7ff;color:#021b20;border:0;border-radius:10px;padding:11px 18px;font:600 15px system-ui,sans-serif;text-decoration:none;cursor:pointer}
.muted{font-size:13px;color:#7fa9ae}.ok{color:#5cf2a5}dl{margin:14px 0 0;font-size:14px}dt{color:#7fa9ae;float:left;clear:left;width:42%}dd{margin:0 0 4px 42%}`;

function bankDetails(co: InvoiceCompany, number: string): string {
  if (!co.account) return "";
  return `<p class="muted">Or pay by EFT:</p><dl>${[
    ["Bank", co.bank],
    ["Account holder", co.holder || co.name],
    ["Account number", co.account],
    ["Branch code", co.branch],
    ["Reference", number],
  ]
    .filter(([, v]) => v)
    .map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`)
    .join("")}</dl>`;
}

export function payPageHtml(p: PayPage, nonce: string): string {
  const who = p.company?.name ? esc(p.company.name) : "Invoice payment";
  const inv = p.number ? `invoice ${esc(p.number)}` : "this invoice";
  const amount = typeof p.amount === "number" ? `<p class="amt">${esc(rand(p.amount))}</p>` : "";
  let body: string;
  let script = "";

  switch (p.kind) {
    case "redirect-form":
      body = `<h1>Paying ${inv}</h1>${amount}<p>Taking you to ${esc(p.form!.provider)} to pay securely…</p>
<form id="go" method="post" action="${esc(p.form!.action)}">${p.form!.fields
        .map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`)
        .join("")}<button class="btn" type="submit">Continue to ${esc(p.form!.provider)}</button></form>`;
      script = `<script nonce="${esc(nonce)}">document.getElementById("go").submit()</script>`;
      break;
    case "paid":
      body = `<h1 class="ok">Paid. Thank you</h1><p>${cap(inv)} from ${who} is paid${p.message ? `: ${esc(p.message)}` : "."}</p>`;
      break;
    case "confirming":
      body = `<h1>Thank you</h1><p>Your payment for ${inv} is being confirmed. It usually takes a minute; ${who} will see it as soon as it does.</p><p class="muted">Reload this page in a moment to see it marked paid.</p>`;
      break;
    case "cancelled":
      body = `<h1>Payment cancelled</h1><p>Nothing was paid for ${inv}.</p>${amount}${p.retry ? `<a class="btn" href="${esc(p.retry)}">Try again</a>` : ""}${p.company ? bankDetails(p.company, p.number ?? "") : ""}`;
      break;
    case "closed":
      body = `<h1>${cap(inv)} is not open for payment</h1><p>It may have been replaced or cancelled. Contact ${who} if you think this is wrong.</p>`;
      break;
    case "unavailable":
      body = `<h1>Paying ${inv}</h1>${amount}<p>Online payment is not available for this invoice right now.</p>${p.company ? bankDetails(p.company, p.number ?? "") : ""}`;
      break;
    case "error":
      body = `<h1>Something went wrong</h1><p>${esc(p.message || "The payment page could not be opened.")}</p>${p.retry ? `<a class="btn" href="${esc(p.retry)}">Try again</a>` : ""}${p.company ? bankDetails(p.company, p.number ?? "") : ""}`;
      break;
    default:
      body = `<h1>This link is not valid</h1><p>Check that the whole link was copied from the invoice or email.</p>`;
  }

  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${who}: pay ${inv}</title><style>${CSS}</style></head><body><main><p class="muted">${who}</p>${body}</main>${script}</body></html>`;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The page's CSP: nothing from elsewhere, the one nonce'd script, and forms only to the provider. */
export function payPageCsp(nonce: string, formTo: string[] = []): string {
  return [
    "default-src 'none'",
    "style-src 'unsafe-inline'",
    `script-src 'nonce-${nonce}'`,
    `form-action ${formTo.length ? formTo.join(" ") : "'none'"}`,
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join("; ");
}
