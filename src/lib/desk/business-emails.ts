import { MIRAISTACK_ACCOUNTS_EMAIL, MIRAISTACK_OUTREACH_EMAIL } from "./brand";

/* ------------------------------------------------------------------ */
/*  A workspace's two business addresses                                */
/*                                                                     */
/*  `accounts` is for money: invoices, receipts, payslips, payment     */
/*  reminders, the client portal and the pay page show it, and those   */
/*  emails ask for replies to it. `outreach` is for sales: messages to */
/*  leads, follow-ups and proposals sign off with it and ask for       */
/*  replies to it. Saved under Settings, Business emails (settings/    */
/*  emails). Empty means "not set": accounts then falls back to the    */
/*  email in the invoicing settings, and MiraiStack's own workspace to */
/*  its accounts@ and outreach@ addresses.                             */
/* ------------------------------------------------------------------ */

export type BusinessEmails = { accounts: string; outreach: string };

const EMAIL = /^[^\s@<>,;"']+@[^\s@<>,;"']+\.[a-z]{2,}$/i;

const one = (v: unknown): string | null => {
  const s = typeof v === "string" ? v.trim().toLowerCase() : "";
  if (!s) return "";
  return s.length <= 200 && EMAIL.test(s) ? s : null;
};

/** The two addresses as saved, or the reason they can't be. */
export function cleanBusinessEmails(raw: unknown): BusinessEmails | { error: string } {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const accounts = one(r.accounts);
  if (accounts === null) return { error: "Check the accounts email address" };
  const outreach = one(r.outreach);
  if (outreach === null) return { error: "Check the outreach email address" };
  return { accounts, outreach };
}

/**
 * The addresses in force: what was saved, else the invoicing email (for
 * accounts), else MiraiStack's own for the home workspace, else "".
 */
export function businessEmailsFrom(emailsDoc: unknown, invoicingDoc: unknown, home: boolean): BusinessEmails {
  const saved = cleanBusinessEmails(emailsDoc);
  const s = "error" in saved ? { accounts: "", outreach: "" } : saved;
  const invoicing = one((invoicingDoc as { email?: unknown } | null | undefined)?.email) || "";
  return {
    accounts: s.accounts || (home ? MIRAISTACK_ACCOUNTS_EMAIL : invoicing),
    outreach: s.outreach || (home ? MIRAISTACK_OUTREACH_EMAIL : ""),
  };
}

/** The addresses from a list of desk settings records, as the server's readers get them. */
export function businessEmailsOf(settings: Array<{ id?: unknown; [k: string]: unknown }>, home: boolean): BusinessEmails {
  return businessEmailsFrom(settings.find((s) => s.id === "emails") ?? null, settings.find((s) => s.id === "invoicing") ?? null, home);
}
