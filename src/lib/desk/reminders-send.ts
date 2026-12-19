import { explainMailError, openMailbox } from "./mailer";
import { readDeskWho } from "./people";
import { cleanReminderPolicy, reminderMessage, remindersDue, type DueReminder, type ReminderPolicy } from "./reminders";
import { isDeskAdmin } from "./roles";
import { mutateDesk, readDeskCollections, readSenderCompany } from "./store";
import { cleanCompany } from "./invoice";
import { accountsEmailFor } from "./brand";
import { toDateKeyInZone } from "@/lib/utils/dates";
import { activeInvoiceProvider } from "@/lib/payments/config";
import { invoicePayUrl } from "@/lib/payments/invoice-pay";
import { WORKSPACE_TIMEZONE } from "@/lib/utils/sast";

/* ------------------------------------------------------------------ */
/*  Sending payment reminders (rules in ./reminders)                   */
/*                                                                     */
/*  Used by the desk's Send buttons, from the admin who presses them,  */
/*  and by the morning run, from the admin the policy names. Each one  */
/*  sent is recorded on the invoice and in the client's log.           */
/* ------------------------------------------------------------------ */

export interface ReminderBook {
  policy: ReminderPolicy;
  company: unknown;
  invoices: Array<Record<string, unknown> & { id: string }>;
  due: DueReminder[];
  today: string;
}

/** The policy, the invoices and what is due today. */
export async function readReminders(orgId: string, today = toDateKeyInZone(new Date(), WORKSPACE_TIMEZONE)): Promise<ReminderBook> {
  const { invoices, settings } = await readDeskCollections(orgId, ["invoices", "settings"]);
  const setting = (id: string) => settings.find((s) => s.id === id);
  const policy = cleanReminderPolicy(setting("reminders"));
  const company = setting("invoicing") ?? {};
  const list = invoices as ReminderBook["invoices"];
  return { policy, company, invoices: list, due: remindersDue(list, policy, company, today), today };
}

export interface ReminderRun {
  sent: Array<{ id: string; number: string; to: string[]; step: string }>;
  failed: Array<{ id: string; number: string; error: string }>;
}

/**
 * Sends the reminders due today, all of them or those for `ids`, from
 * `sender`'s own mailbox. The sender must be a desk admin.
 */
export async function sendReminders(opts: {
  orgId: string;
  sender: { uid: string; name: string };
  ids?: string[];
  auto: boolean;
}): Promise<ReminderRun> {
  const { orgId, sender } = opts;
  const who = await readDeskWho(orgId, sender.uid);
  if (!isDeskAdmin(who)) throw new Error(`${sender.name || "The sender"} is not a desk admin, so cannot send payment reminders.`);

  const book = await readReminders(orgId);
  const want = opts.ids ? new Set(opts.ids) : null;
  const due = book.due.filter((d) => !want || want.has(d.id));
  const run: ReminderRun = { sent: [], failed: [] };
  if (!due.length) return run;

  const mailbox = await openMailbox(orgId, sender.uid);
  if (!mailbox) throw new Error(`${sender.name || "The sender"} has not connected a Zoho mailbox under My profile.`);

  const online = await activeInvoiceProvider(orgId).catch(() => null);
  const workspace = await readSenderCompany(orgId);
  const accounts = accountsEmailFor(orgId);
  try {
    for (const r of due) {
      const inv = book.invoices.find((i) => i.id === r.id)!;
      const co = cleanCompany(inv.co && typeof inv.co === "object" ? inv.co : book.company);
      const msg = reminderMessage(r, inv, book.company, sender.name, online ? invoicePayUrl(orgId, r.id) : undefined);
      let messageId = "";
      try {
        const info = await mailbox.transport.sendMail({
          from: { name: (co.name || workspace) ? `${sender.name} | ${co.name || workspace}` : sender.name, address: mailbox.user },
          to: r.to,
          ...(accounts ? { replyTo: accounts } : {}),
          subject: msg.subject,
          text: msg.text,
        });
        messageId = info.messageId || "";
      } catch (err) {
        console.error("[Reminders] Could not send", r.number, (err as Error)?.message);
        run.failed.push({ id: r.id, number: r.number, error: explainMailError(err) });
        continue;
      }
      run.sent.push({ id: r.id, number: r.number, to: r.to, step: r.step });

      const label = r.step === "before" ? "due-date reminder" : "payment reminder";
      try {
        await mutateDesk(
          orgId,
          [
            { col: "invoices", id: r.id, push: { field: "reminders", item: { step: r.step, to: r.to, auto: opts.auto, subject: msg.subject, id: messageId } } },
            ...(r.lead
              ? [{ col: "leads", id: r.lead, push: { field: "log", item: { text: `${opts.auto ? "Automatic " : ""}${label} for ${r.number} sent to ${r.to.join(", ")}` } } }]
              : []),
          ],
          sender.name,
          who
        );
      } catch (err) {
        // It has gone out, so it is not a failed send; tomorrow's run will not repeat it only if recorded.
        console.error("[Reminders] Sent but could not record", r.number, err);
      }
    }
  } finally {
    mailbox.transport.close();
  }
  return run;
}
