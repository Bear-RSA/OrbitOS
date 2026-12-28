import { adminDb } from "@/lib/firebase/admin";
import { mutateDesk, readDeskItem, readDeskCollections } from "./store";
import { leadMoveOps } from "./lead-moves";
import type { DeskWho } from "./roles";
import {
  explainGraphError,
  msgKey,
  statusMovesOn,
  waNumber,
  type WaConfig,
  type WaInbound,
  type WaMedia,
  type WaStatus,
} from "./whatsapp";

/* ------------------------------------------------------------------ */
/*  WhatsApp: storage and sending                                      */
/*                                                                     */
/*  organizations/{orgId}/waChats/{waId}             one conversation  */
/*  organizations/{orgId}/waChats/{waId}/messages/{key}  one message   */
/*                                                                     */
/*  waId is the customer's number as WhatsApp ids it (27821234567).    */
/*  Like the rest of the desk these have no Firestore rule, so only    */
/*  the server (Admin SDK) reads and writes them.                      */
/* ------------------------------------------------------------------ */

export interface WaChat {
  waId: string;
  name: string;
  /** The desk lead this number belongs to, found by its WhatsApp or phone number, or linked by hand. */
  lead: string | null;
  /** Set when someone unlinked the lead by hand, so it is not linked again by number. */
  leadOff?: boolean;
  lastAt: number;
  lastText: string;
  lastDir: "in" | "out";
  lastInAt: number;
  unread: number;
  /** Our phone number id they last wrote to (or we last wrote from), so replies go out from the same number. */
  via: string;
}

export interface WaMessage {
  id: string;
  dir: "in" | "out";
  type: string;
  text: string;
  at: number;
  status?: string;
  error?: string;
  by?: string;
  media?: WaMedia | null;
}

const chats = (orgId: string) => adminDb.collection("organizations").doc(orgId).collection("waChats");

const asChat = (waId: string, d: FirebaseFirestore.DocumentData | undefined): WaChat => ({
  waId,
  name: String(d?.name || ""),
  lead: typeof d?.lead === "string" && d.lead ? d.lead : null,
  leadOff: d?.leadOff === true,
  lastAt: Number(d?.lastAt) || 0,
  lastText: String(d?.lastText || ""),
  lastDir: d?.lastDir === "out" ? "out" : "in",
  lastInAt: Number(d?.lastInAt) || 0,
  unread: Number(d?.unread) || 0,
  via: typeof d?.via === "string" ? d.via : "",
});

/** The desk's leads by WhatsApp number (or phone, when no WhatsApp number is on the lead). */
async function leadsByNumber(orgId: string): Promise<Map<string, string>> {
  const { leads } = await readDeskCollections(orgId, ["leads"]);
  const out = new Map<string, string>();
  for (const l of leads) {
    const nums = [l.wa, ...String(l.phone || "").split(/[,;/]/)].map(waNumber).filter(Boolean);
    for (const n of nums) if (!out.has(n)) out.set(n, String(l.id));
  }
  return out;
}

const preview = (t: string) => t.replace(/\s+/g, " ").slice(0, 140);

/** Saves incoming messages. A message Meta sends twice is saved once. Returns how many were new. */
export async function saveInbound(orgId: string, msgs: WaInbound[]): Promise<number> {
  if (!msgs.length) return 0;
  let byNumber: Map<string, string> | null = null;
  let added = 0;
  for (const m of msgs) {
    const chatRef = chats(orgId).doc(m.waId);
    const msgRef = chatRef.collection("messages").doc(msgKey(m.id));
    const existing = await chatRef.get();
    const chat = existing.exists ? asChat(m.waId, existing.data()) : null;
    let lead = chat?.lead ?? null;
    if (!lead && !chat?.leadOff) {
      byNumber ??= await leadsByNumber(orgId);
      lead = byNumber.get(m.waId) ?? null;
    }
    const isNew = await adminDb.runTransaction(async (tx) => {
      const [seen, c] = await Promise.all([tx.get(msgRef), tx.get(chatRef)]);
      if (seen.exists) return false;
      const cur = c.exists ? asChat(m.waId, c.data()) : null;
      const newest = !cur || m.at >= cur.lastAt;
      tx.set(msgRef, { id: m.id, dir: "in", type: m.type, text: m.text, at: m.at, media: m.media });
      tx.set(
        chatRef,
        {
          waId: m.waId,
          name: m.name || cur?.name || "",
          lead,
          unread: (cur?.unread || 0) + 1,
          lastInAt: Math.max(cur?.lastInAt || 0, m.at),
          ...(m.via ? { via: m.via } : {}),
          ...(newest ? { lastAt: m.at, lastText: preview(m.text), lastDir: "in" } : {}),
        },
        { merge: true }
      );
      return true;
    });
    if (isNew) {
      added++;
      if (lead) await replyMovesLead(orgId, lead, m.text);
    }
  }
  return added;
}

/** Inbound messages are recorded with an admin's reach: WhatsApp, not a person, made the change. */
const WA_SYSTEM: DeskWho = { role: "admin", user: null };

/**
 * A reply from a lead moves it to Replied (once: later messages in the chat leave the lead alone,
 * so a busy conversation doesn't fill the desk's history). Never fails the webhook.
 */
async function replyMovesLead(orgId: string, leadId: string, text: string): Promise<void> {
  try {
    const lead = await readDeskItem(orgId, "leads", leadId);
    if (!lead) return;
    const said = String(text || "").replace(/\s+/g, " ").trim().slice(0, 140);
    const ops = await leadMoveOps(orgId, { ...lead, id: leadId }, "replied", `WhatsApp reply${said ? `: "${said}"` : ""}`);
    if (ops.length) await mutateDesk(orgId, ops, "WhatsApp", WA_SYSTEM);
  } catch (err) {
    console.warn("[WhatsApp] Reply saved, but the lead was not moved:", (err as Error).message);
  }
}

/** Delivery receipts for messages the desk sent. Receipts for messages sent elsewhere are ignored. */
export async function saveStatuses(orgId: string, statuses: WaStatus[]): Promise<void> {
  for (const st of statuses) {
    const ref = chats(orgId).doc(st.waId).collection("messages").doc(msgKey(st.id));
    await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists || !statusMovesOn(snap.data()?.status, st.status)) return;
      tx.update(ref, { status: st.status, statusAt: st.at, ...(st.error ? { error: st.error } : {}) });
    });
  }
}

export async function listChats(orgId: string, limit = 200): Promise<WaChat[]> {
  const snap = await chats(orgId).orderBy("lastAt", "desc").limit(limit).get();
  return snap.docs.map((d) => asChat(d.id, d.data()));
}

export async function readChat(orgId: string, waId: string): Promise<WaChat | null> {
  const snap = await chats(orgId).doc(waId).get();
  return snap.exists ? asChat(waId, snap.data()) : null;
}

/** The last `limit` messages, oldest first, and the chat marked read. */
export async function readThread(orgId: string, waId: string, limit = 200): Promise<WaMessage[]> {
  const ref = chats(orgId).doc(waId);
  const snap = await ref.collection("messages").orderBy("at", "desc").limit(limit).get();
  await ref.set({ unread: 0 }, { merge: true });
  return snap.docs
    .map((d) => {
      const x = d.data();
      return {
        id: String(x.id || d.id),
        dir: x.dir === "out" ? "out" : "in",
        type: String(x.type || "text"),
        text: String(x.text || ""),
        at: Number(x.at) || 0,
        ...(x.status ? { status: String(x.status) } : {}),
        ...(x.error ? { error: String(x.error) } : {}),
        ...(x.by ? { by: String(x.by) } : {}),
        ...(x.media ? { media: x.media as WaMedia } : {}),
      } as WaMessage;
    })
    .reverse();
}

/** Records a message the desk sent. */
export async function saveOutbound(
  orgId: string,
  waId: string,
  m: { id: string; type: string; text: string; by: string },
  extra: { name?: string; lead?: string | null; via?: string } = {}
): Promise<void> {
  const chatRef = chats(orgId).doc(waId);
  const at = Date.now();
  const batch = adminDb.batch();
  batch.set(chatRef.collection("messages").doc(msgKey(m.id)), { ...m, dir: "out", at, status: "sent" });
  batch.set(
    chatRef,
    {
      waId,
      lastAt: at,
      lastText: preview(m.text),
      lastDir: "out",
      ...(extra.name ? { name: extra.name } : {}),
      ...(extra.lead ? { lead: extra.lead, leadOff: false } : {}),
      ...(extra.via ? { via: extra.via } : {}),
    },
    { merge: true }
  );
  await batch.commit();
}

export async function linkChat(orgId: string, waId: string, lead: string | null): Promise<void> {
  await chats(orgId).doc(waId).set({ lead, leadOff: lead === null }, { merge: true });
}

/** Sends one message through Meta's Cloud API, from `from` (one of our phone number ids). Returns Meta's message id. */
export async function sendWa(cfg: WaConfig, payload: object, from = cfg.phoneId): Promise<{ id: string; waId: string }> {
  const res = await fetch(`https://graph.facebook.com/${cfg.version}/${encodeURIComponent(from)}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15_000),
  });
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) throw Object.assign(new Error(explainGraphError(res.status, body)), { status: 502 });
  const b = (body || {}) as { messages?: Array<{ id?: string }>; contacts?: Array<{ wa_id?: string }> };
  const id = String(b.messages?.[0]?.id || "");
  if (!id) throw Object.assign(new Error("WhatsApp did not confirm the message."), { status: 502 });
  return { id, waId: waNumber(b.contacts?.[0]?.wa_id) };
}
