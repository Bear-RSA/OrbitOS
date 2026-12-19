import { deskJson, readJson, withDeskAdmin } from "@/lib/desk/http";
import { openMailbox } from "@/lib/desk/mailer";
import { DeskOpError } from "@/lib/desk/ops";
import { readDeskWho } from "@/lib/desk/people";
import { cleanReminderPolicy, reminderMessage } from "@/lib/desk/reminders";
import { readReminders, sendReminders } from "@/lib/desk/reminders-send";
import { viewFor } from "@/lib/desk/roles";
import { activeInvoiceProvider } from "@/lib/payments/config";
import { invoicePayUrl } from "@/lib/payments/invoice-pay";
import { mutateDesk, readDeskState } from "@/lib/desk/store";
import { planAllows, resolveOrgPlan } from "@/lib/auth/permissions";

/* ------------------------------------------------------------------ */
/*  Payment reminders (lib/desk/reminders)                             */
/*                                                                     */
/*  GET                  what is due today, with each email to read    */
/*  POST {send: [ids]}   sends those, from the caller's own mailbox    */
/*  POST {policy}        saves the reminder settings                   */
/*                                                                     */
/*  Admins only, like the rest of the company's money. The policy is   */
/*  written only here (the patch route refuses it): turning automatic  */
/*  sending on makes the caller the sender, so nobody can set the      */
/*  morning run to send from someone else's mailbox.                   */
/* ------------------------------------------------------------------ */

export const maxDuration = 60;
const REFUSAL = "Only an admin can send payment reminders";

export async function GET() {
  return withDeskAdmin(REFUSAL, async (caller) => {
    try {
      const book = await readReminders(caller.orgId);
      const online = await activeInvoiceProvider(caller.orgId).catch(() => null);
      const due = book.due.map((r) => {
        const inv = book.invoices.find((i) => i.id === r.id)!;
        return { ...r, ...reminderMessage(r, inv, book.company, caller.name, online ? invoicePayUrl(caller.orgId, r.id) : undefined) };
      });
      return deskJson({ due, policy: book.policy, today: book.today });
    } catch (err) {
      console.error("[Reminders] Could not read:", err);
      return deskJson({ error: "Could not work out the reminders" }, 500);
    }
  });
}

export async function POST(req: Request) {
  return withDeskAdmin(REFUSAL, async (caller) => {
    const b = await readJson(req);
    const who = await readDeskWho(caller.orgId, caller.uid);
    const answer = async (extra: object) =>
      deskJson({ ...extra, state: viewFor(await readDeskState(caller.orgId), who), me: caller.name, role: who.role });

    try {
      if (b.policy) {
        const asked = cleanReminderPolicy({ ...(b.policy as object), from: null });
        const wantsAuto = (b.policy as Record<string, unknown>).auto === true;
        const current = cleanReminderPolicy((await readReminders(caller.orgId)).policy);
        let from = current.from;
        // Whoever turns automatic sending on becomes the sender; saving other changes keeps the sender.
        if (wantsAuto && (!current.auto || !from)) {
          const mailbox = await openMailbox(caller.orgId, caller.uid);
          if (!mailbox) return deskJson({ error: "Connect your Zoho mailbox under My profile first: automatic reminders go out from it." }, 400);
          mailbox.transport.close();
          from = { uid: caller.uid, name: caller.name, email: mailbox.user };
        }
        const policy = { ...asked, auto: wantsAuto && !!from, from };
        await mutateDesk(caller.orgId, [{ col: "settings", id: "reminders", set: policy }], caller.name, who);
        return answer({ policy });
      }

      if (!planAllows(await resolveOrgPlan(caller.orgId), "reminders")) {
        return deskJson({ error: "Payment reminders come with Starter, Growth and Business." }, 403);
      }
      const ids = Array.isArray(b.send) ? b.send.filter((x): x is string => typeof x === "string").slice(0, 100) : [];
      if (!ids.length) return deskJson({ error: "Pick the reminders to send" }, 400);
      const run = await sendReminders({ orgId: caller.orgId, sender: { uid: caller.uid, name: caller.name }, ids, auto: false });
      return answer(run);
    } catch (err) {
      if (err instanceof DeskOpError) return deskJson({ error: err.message }, err.status);
      console.error("[Reminders] Failed:", err);
      return deskJson({ error: (err as Error)?.message || "Could not send the reminders" }, 400);
    }
  });
}
