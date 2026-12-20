/* ------------------------------------------------------------------ */
/*  The mail servers a member's mailbox can send through                */
/*                                                                     */
/*  A fixed list, never a host the browser names: the server opens a   */
/*  connection to whatever is saved here, so an open field would let a */
/*  member point it anywhere. Each needs an app password, never the    */
/*  mailbox's own password.                                            */
/*                                                                     */
/*  Microsoft 365: Microsoft is retiring password (Basic) sign-in for  */
/*  SMTP. Existing tenants keep it until a removal date it will name   */
/*  in the second half of 2027; tenants made from December 2026 have   */
/*  it off by default. Their admin must allow SMTP AUTH for the        */
/*  mailbox. Outlook.com personal accounts no longer allow it at all,  */
/*  so they are not offered.                                           */
/* ------------------------------------------------------------------ */

export type MailProvider = "zoho" | "google" | "microsoft";

export interface MailHost {
  host: string;
  label: string;
  provider: MailProvider;
  port: number;
  /** TLS from the start (465), or STARTTLS on a plain connection (587). */
  secure: boolean;
}

const zoho = (host: string, label: string): MailHost => ({ host, label, provider: "zoho", port: 465, secure: true });

export const MAIL_HOSTS: MailHost[] = [
  zoho("smtppro.zoho.com", "Zoho Mail, business email on your own domain"),
  zoho("smtp.zoho.com", "Zoho Mail, personal @zoho.com address"),
  zoho("smtppro.zoho.eu", "Zoho Mail, business, Europe account"),
  zoho("smtp.zoho.eu", "Zoho Mail, personal, Europe account"),
  zoho("smtppro.zoho.in", "Zoho Mail, business, India account"),
  zoho("smtp.zoho.in", "Zoho Mail, personal, India account"),
  zoho("smtppro.zoho.com.au", "Zoho Mail, business, Australia account"),
  zoho("smtp.zoho.com.au", "Zoho Mail, personal, Australia account"),
  { host: "smtp.gmail.com", label: "Gmail or Google Workspace", provider: "google", port: 465, secure: true },
  { host: "smtp.office365.com", label: "Microsoft 365 (Outlook for business)", provider: "microsoft", port: 587, secure: false },
];

export const DEFAULT_MAIL_HOST = "smtppro.zoho.com";

/** The saved host's settings; an unknown or missing host is treated as the default. */
export function mailHostOf(host: unknown): MailHost {
  return MAIL_HOSTS.find((h) => h.host === host) ?? MAIL_HOSTS[0];
}

export function isMailHost(host: unknown): host is string {
  return MAIL_HOSTS.some((h) => h.host === host);
}

/** Nodemailer's connection settings for a host. */
export function smtpOptions(host: unknown, user: string, pass: string, timeoutMs = 12_000) {
  const h = mailHostOf(host);
  return {
    host: h.host,
    port: h.port,
    secure: h.secure,
    // On 587, refuse to send a password over a connection that didn't upgrade to TLS.
    ...(h.secure ? {} : { requireTLS: true }),
    auth: { user, pass },
    connectionTimeout: timeoutMs,
    greetingTimeout: timeoutMs,
  };
}

const NAME: Record<MailProvider, string> = { zoho: "Zoho", google: "Google", microsoft: "Microsoft" };

/** The provider's name, for messages. */
export const providerName = (host: unknown): string => NAME[mailHostOf(host).provider];

/** Where to make an app password, in words. */
export function appPasswordHelp(host: unknown): string {
  switch (mailHostOf(host).provider) {
    case "google":
      return "Use an app password: in your Google Account open Security, turn on 2-Step Verification, then App passwords.";
    case "microsoft":
      return "Use an app password, and ask your Microsoft 365 admin to allow SMTP AUTH for your mailbox. Microsoft is retiring this kind of sign-in, so it may stop working when Microsoft ends it.";
    default:
      return "Use an app password from your Zoho account (accounts.zoho.com, Security, App passwords), and check that SMTP access is on in Zoho Mail settings.";
  }
}
