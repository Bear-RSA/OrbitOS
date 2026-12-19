/* ------------------------------------------------------------------ */
/*  MiraiStack's brand, for the papers the desk makes (invoices)       */
/*                                                                     */
/*  The logo is public/desk/logo.png (323x88) as a JPEG on its own     */
/*  dark background, inlined so a PDF or a sandboxed page needs no     */
/*  request to show it. Made with sharp; remake it if the logo changes.*/
/* ------------------------------------------------------------------ */

import { isDeskOrg } from "./access-client";

/**
 * MiraiStack's address for anything about money: invoices, receipts,
 * payslips, payment reminders and the client portal show it, and those
 * emails ask for replies to it. Sales mail keeps info@.
 */
export const MIRAISTACK_ACCOUNTS_EMAIL = "accounts@miraistack.co.za";

/** MiraiStack's address for sales: messages to leads, follow-ups and proposals. */
export const MIRAISTACK_OUTREACH_EMAIL = "outreach@miraistack.co.za";

/** The accounts address for the home workspace, or "" for every other workspace. */
export const accountsEmailFor = (orgId: string | undefined | null): string => (isDeskOrg(orgId) ? MIRAISTACK_ACCOUNTS_EMAIL : "");

export const BRAND = {
  /** The logo's dark teal, behind the header and the amount due. */
  night: "#021b20",
  /** The logo's neon cyan: on dark only, it is too light to read on white. */
  cyan: "#00f7ff",
  /** A deeper cyan that reads on white paper: rules, headings, links. */
  teal: "#00939a",
  /** A pale cyan wash for notes on white. */
  wash: "#e8fbfc",
} as const;


export const MIRAISTACK_LOGO =
  "data:image/jpeg;base64," +
  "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";
