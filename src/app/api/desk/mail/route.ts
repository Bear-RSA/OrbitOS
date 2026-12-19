import { deskJson, readJson, withDeskCaller } from "@/lib/desk/http";
import { DESK_ID } from "@/lib/desk/ops";
import { explainMailError, openMailbox } from "@/lib/desk/mailer";
import { readDeskWho } from "@/lib/desk/people";
import { canSeeLead } from "@/lib/desk/roles";
import { mutateDesk, readDeskLead, readSenderCompany } from "@/lib/desk/store";
import { accountsEmailFor, MIRAISTACK_OUTREACH_EMAIL } from "@/lib/desk/brand";
import { isDeskOrg } from "@/lib/desk/access";

/* ------------------------------------------------------------------ */
/*  Email from a member's own Zoho mailbox                             */
/*                                                                     */
/*  POST {test: true}                        checks the connection     */
/*  POST {to, subject, text, lead, attach}   sends, and logs it on the */
/*                                           lead                      */
/*                                                                     */
/*  Only ever sends as the signed-in member, from the mailbox they     */
/*  connected themselves under My profile.                             */
/* ------------------------------------------------------------------ */

const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;
/* Vercel refuses request bodies over 4.5 MB, and base64 adds a third. */
const MAX_ATTACHMENT = 3 * 1024 * 1024;
const OPT_OUT = 'If you would rather not hear from us, reply "unsubscribe" and we will remove your details.';

export const maxDuration = 30;

export async function POST(req: Request) {
  return withDeskCaller(async (caller) => {
    const b = await readJson(req);
    const mailbox = await openMailbox(caller.orgId, caller.uid);
    if (!mailbox) return deskJson({ error: "Connect your Zoho mailbox under My profile first" }, 400);
    const { transport, user } = mailbox;

    try {
      if (b.test) {
        await transport.verify();
        return deskJson({ ok: true, message: `Connected to Zoho as ${user}` });
      }

      const to = String(b.to || "").split(/[,;\s]+/).filter(Boolean);
      if (!to.length || to.length > 10 || !to.every((x) => EMAIL.test(x))) {
        return deskJson({ error: "Check the To address" }, 400);
      }
      const subject = String(b.subject || "").replace(/[\r\n]+/g, " ").trim().slice(0, 200);
      let text = String(b.text || "").trim().slice(0, 20_000);
      if (!subject || !text) return deskJson({ error: "Add a subject and a message" }, 400);
      // POPIA: every outreach email carries an opt-out.
      if (!/unsubscribe|opt[ -]out|rather not hear from us/i.test(text)) text += `\n\n${OPT_OUT}`;

      const attach = b.attach as { name?: unknown; type?: unknown; data?: unknown } | undefined;
      const attachments = [];
      if (attach?.data) {
        const content = Buffer.from(String(attach.data), "base64");
        if (content.length > MAX_ATTACHMENT) return deskJson({ error: "The attachment is over 3 MB" }, 400);
        attachments.push({
          filename: String(attach.name || "").replace(/[^\w.\- ]+/g, "").slice(0, 100) || "attachment.pdf",
          content,
          contentType: String(attach.type || "application/pdf"),
        });
      }

      // Checked before sending, so no email goes out to a lead that is not theirs.
      const leadId = b.lead ? String(b.lead) : "";
      const who = await readDeskWho(caller.orgId, caller.uid);
      if (leadId) {
        const lead = DESK_ID.test(leadId) ? await readDeskLead(caller.orgId, leadId) : null;
        if (!lead || !canSeeLead(lead, who)) return deskJson({ error: "Lead not found" }, 404);
      }

      const company = await readSenderCompany(caller.orgId);
      // MiraiStack's replies go to accounts@ for invoices, receipts and payslips
      // (`money`), and to outreach@ for everything else the desk sends: leads,
      // follow-ups and proposals.
      const replyTo = !isDeskOrg(caller.orgId) ? "" : b.money === true ? accountsEmailFor(caller.orgId) : MIRAISTACK_OUTREACH_EMAIL;
      const info = await transport.sendMail({
        from: { name: company ? `${caller.name} | ${company}` : caller.name, address: user },
        to,
        ...(replyTo ? { replyTo } : {}),
        subject,
        text,
        attachments,
      });

      let logged = false;
      if (leadId) {
        const item = {
          text: `Email sent to ${to.join(", ")}: ${subject}`,
          email: { to, subject, id: info.messageId || "" },
        };
        const lastTouch = new Date().toISOString().slice(0, 10);
        try {
          await mutateDesk(
            caller.orgId,
            [{ col: "leads", id: leadId, set: { lastTouch }, push: { field: "log", item } }],
            caller.name,
            who
          );
          logged = true;
        } catch (err) {
          // The email has gone, so this must not be reported as a failed send.
          console.error("[Desk] Sent an email but could not log it:", err);
        }
      }
      return deskJson({ ok: true, message: `Sent from ${user}`, logged });
    } catch (err) {
      console.error("[Desk] Zoho mail failed:", (err as Error)?.message);
      return deskJson({ error: explainMailError(err) }, 502);
    } finally {
      transport.close();
    }
  });
}
