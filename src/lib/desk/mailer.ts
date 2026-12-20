import nodemailer, { type Transporter } from "nodemailer";

import { appPasswordHelp, mailHostOf, providerName, smtpOptions } from "./mail-hosts";
import { readDeskMail } from "./people";
import { unseal } from "./seal";

/* ------------------------------------------------------------------ */
/*  A member's own mailbox (Zoho, Google or Microsoft 365)             */
/*                                                                     */
/*  The desk only ever sends as a member, from the mailbox they        */
/*  connected under My profile. Shared by the mail route and payment   */
/*  reminders.                                                         */
/* ------------------------------------------------------------------ */

export interface Mailbox {
  transport: Transporter;
  /** The mailbox's address, which every email goes out from. */
  user: string;
  /** Its mail server, for error messages. */
  host: string;
}

/** The member's mailbox, ready to send, or null when they have not connected one. Close it when done. */
export async function openMailbox(orgId: string, uid: string): Promise<Mailbox | null> {
  const mail = await readDeskMail(orgId, uid);
  const pass = unseal(mail?.pass);
  if (!mail || !pass) return null;
  const host = mailHostOf(mail.host).host;
  const transport = nodemailer.createTransport(smtpOptions(host, mail.user, pass));
  return { transport, user: mail.user, host };
}

/** What went wrong, in words the member can act on. */
export function explainMailError(err: unknown, host?: string): string {
  const m = String((err as Error)?.message || err || "");
  const who = providerName(host);
  if (/535|auth|credentials|Invalid login/i.test(m)) return `${who} refused the login. ${appPasswordHelp(host)} Check the mail server under My profile.`;
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|timeout/i.test(m)) return `Could not reach the ${who} mail server. Check the server choice under My profile.`;
  if (/550|553|relay|not allowed/i.test(m)) return `${who} would not send from that address. The sender must be your own mailbox.`;
  return `${who} could not send the email: ${m.slice(0, 160)}`;
}
