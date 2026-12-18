import { deskJson, readJson, withDeskCaller } from "@/lib/desk/http";
import { DESK_ID, type DeskDoc } from "@/lib/desk/ops";
import { readDeskWho } from "@/lib/desk/people";
import { canSeeLead, type DeskWho } from "@/lib/desk/roles";
import { mutateDesk, readDeskCollections } from "@/lib/desk/store";
import {
  cleanText,
  readWaConfig,
  templateMessage,
  textMessage,
  waNumber,
  waSetup,
  windowOpen,
} from "@/lib/desk/whatsapp";
import { linkChat, listChats, readChat, readThread, saveOutbound, sendWa, type WaChat } from "@/lib/desk/whatsapp-store";

/* ------------------------------------------------------------------ */
/*  The desk's shared WhatsApp inbox (lib/desk/whatsapp)               */
/*                                                                     */
/*  GET                      what is set up, and the conversations     */
/*  GET  ?chat=<waId>        one conversation's messages (marks read)  */
/*  POST {action: "send", chat, text}        a reply, inside the       */
/*                                           24-hour window            */
/*  POST {action: "template", chat | lead}   the approved template,    */
/*                                           to start or reopen one    */
/*  POST {action: "link", chat, lead|null}   which lead it belongs to  */
/*                                                                     */
/*  Owners and executives see every conversation. Anyone else sees     */
/*  the ones about leads they can see, and numbers not yet linked to   */
/*  a lead (a shared business number: someone has to answer them).     */
/* ------------------------------------------------------------------ */

export const maxDuration = 30;

const fail = (message: string, status = 400) => Object.assign(new Error(message), { status });

async function leadsFor(orgId: string) {
  const { leads } = await readDeskCollections(orgId, ["leads"]);
  return new Map(leads.map((l) => [String(l.id), l]));
}

const sees = (chat: WaChat, leads: Map<string, DeskDoc>, who: DeskWho) => {
  if (who.role === "admin" || !chat.lead) return true;
  const l = leads.get(chat.lead);
  return !l || canSeeLead(l, who);
};

function answer(err: unknown) {
  const e = err as Error & { status?: number };
  if (!e.status) console.error("[Desk] WhatsApp failed:", err);
  return deskJson({ error: e.status ? e.message : "Something went wrong with WhatsApp. Try again." }, e.status || 500);
}

export async function GET(req: Request) {
  return withDeskCaller(async (caller) => {
    try {
      const setup = waSetup(readWaConfig());
      const who = await readDeskWho(caller.orgId, caller.uid);
      // Owners see every conversation, so only others need the leads to filter by.
      const leads = who.role === "admin" ? new Map<string, DeskDoc>() : await leadsFor(caller.orgId);
      const id = waNumber(new URL(req.url).searchParams.get("chat"));
      if (id) {
        const chat = await readChat(caller.orgId, id);
        if (!chat || !sees(chat, leads, who)) throw fail("That conversation is not on your desk.", 404);
        const messages = await readThread(caller.orgId, id);
        return deskJson({ setup, chat: { ...chat, unread: 0 }, messages, open: windowOpen(chat.lastInAt) });
      }
      const chats = (await listChats(caller.orgId)).filter((c) => sees(c, leads, who));
      return deskJson({ setup, chats: chats.map((c) => ({ ...c, open: windowOpen(c.lastInAt) })) });
    } catch (err) {
      return answer(err);
    }
  });
}

export async function POST(req: Request) {
  return withDeskCaller(async (caller) => {
    try {
      const b = await readJson(req);
      const cfg = readWaConfig();
      const who = await readDeskWho(caller.orgId, caller.uid);
      const leads = await leadsFor(caller.orgId);
      const chatId = waNumber(b.chat);
      const chat = chatId ? await readChat(caller.orgId, chatId) : null;
      if (chat && !sees(chat, leads, who)) throw fail("That conversation is not on your desk.", 404);

      if (b.action === "link") {
        if (!chat) throw fail("Pick a conversation.");
        const leadId = b.lead === null || b.lead === "" ? null : String(b.lead);
        if (leadId !== null) {
          const l = DESK_ID.test(leadId) ? leads.get(leadId) : undefined;
          if (!l || !canSeeLead(l, who)) throw fail("That lead is not on your desk.", 404);
        }
        await linkChat(caller.orgId, chat.waId, leadId);
        return deskJson({ ok: true, lead: leadId });
      }

      if (b.action !== "send" && b.action !== "template") throw fail("Unknown action");
      if (!waSetup(cfg).sending) throw fail("WhatsApp sending is not set up yet. An Owner adds the Meta details first (see the WhatsApp page).", 503);

      if (b.action === "send") {
        if (!chat) throw fail("Pick a conversation.");
        const text = cleanText(b.text);
        if (!text) throw fail("Write a message first.");
        if (!windowOpen(chat.lastInAt)) throw fail("More than 24 hours since their last message: WhatsApp only allows the template now.", 409);
        const sent = await sendWa(cfg, textMessage(chat.waId, text));
        await saveOutbound(caller.orgId, chat.waId, { id: sent.id, type: "text", text, by: caller.name });
        return deskJson({ ok: true, id: sent.id });
      }

      // template: to a conversation, or to a lead's WhatsApp number to start one.
      let to = chat?.waId || "";
      let leadId: string | null = chat?.lead || null;
      let name = chat?.name || "";
      if (!to) {
        const l = typeof b.lead === "string" && DESK_ID.test(b.lead) ? leads.get(b.lead) : undefined;
        if (!l || !canSeeLead(l, who)) throw fail("That lead is not on your desk.", 404);
        to = waNumber(l.wa) || waNumber(String(l.phone || "").split(/[,;/]/)[0]);
        if (!to) throw fail("This lead has no WhatsApp or mobile number. Add one on the lead first.");
        leadId = String(l.id);
        name = String(l.name || "");
      }
      const sent = await sendWa(cfg, templateMessage(to, cfg.template, cfg.templateLang));
      const waId = sent.waId || to;
      await saveOutbound(
        caller.orgId,
        waId,
        { id: sent.id, type: "template", text: `[Template: ${cfg.template}]`, by: caller.name },
        { name: chat ? undefined : name, lead: chat ? undefined : leadId }
      );
      if (leadId && leads.get(leadId)) {
        await mutateDesk(
          caller.orgId,
          [{ col: "leads", id: leadId, push: { field: "log", item: { text: "WhatsApp: sent the opening template. Their reply lands in the WhatsApp inbox." } } }],
          caller.name,
          who
        ).catch((err) => console.warn("[Desk] WhatsApp sent, but the lead log was not updated:", (err as Error).message));
      }
      return deskJson({ ok: true, id: sent.id, chat: waId });
    } catch (err) {
      return answer(err);
    }
  });
}
