import nodemailer, { type Transporter } from "nodemailer";

import { readDeskMail } from "./people";
import { unseal } from "./seal";

/* ------------------------------------------------------------------ */
/*  A member's own Zoho mailbox                                        */
/*                                                                     */
/*  The desk only ever sends as a member, from the mailbox they        */
/*  connected under My profile. Shared by the mail route and payment   */
/*  reminders.                                                         */
/* ------------------------------------------------------------------ */

export interface Mailbox {
  transport: Transporter;
  /** The mailbox's address, which every email goes out from. */
  user: string;
}

/** The member's mailbox, ready to send, or null when they have not connected one. Close it when done. */
export async function openMailbox(orgId: string, uid: string): Promise<Mailbox | null> {
  const mail = await readDeskMail(orgId, uid);
  const pass = unseal(mail?.pass);
  if (!mail || !pass) return null;
  const transport = nodemailer.createTransport({
    host: mail.host || "smtppro.zoho.com",
    port: 465,
    secure: true,
    auth: { user: mail.user, pass },
    connectionTimeout: 12_000,
    greetingTimeout: 12_000,
  });
  return { transport, user: mail.user };
}

/** What went wrong, in words the member can act on. */
export function explainMailError(err: unknown): string {
  const m = String((err as Error)?.message || err || "");
  if (/535|auth|credentials|Invalid login/i.test(m))
    return "Zoho refused the login. Use an app password from your Zoho account (accounts.zoho.com, Security, App passwords) and check the mail server under My profile.";
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|timeout/i.test(m))
    return "Could not reach the Zoho mail server. Check the server choice under My profile.";
  if (/550|553|relay|not allowed/i.test(m))
    return "Zoho would not send from that address. The sender must be your own Zoho mailbox.";
  return `Zoho could not send the email: ${m.slice(0, 160)}`;
}
