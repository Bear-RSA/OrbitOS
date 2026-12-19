import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/* ------------------------------------------------------------------ */
/*  WhatsApp: the rules (WhatsApp Business Cloud API, by Meta)         */
/*                                                                     */
/*  The desk's shared WhatsApp inbox talks to Meta's Cloud API:        */
/*    in   Meta posts each message and delivery receipt to the         */
/*         webhook (app/api/whatsapp/webhook), signed with the app     */
/*         secret;                                                     */
/*    out  the desk posts to graph.facebook.com/<v>/<number id>/       */
/*         messages with the access token (app/api/desk/whatsapp).     */
/*                                                                     */
/*  Each workspace connects its own Meta app and numbers under         */
/*  Settings, Integrations (lib/desk/whatsapp-config); its webhook is  */
/*  /api/whatsapp/webhook/<orgId>. MiraiStack's own workspace may      */
/*  still run on the server's WHATSAPP_* values (.env.example), at the */
/*  original /api/whatsapp/webhook. Until one is set, the inbox shows  */
/*  how to set it up.                                                  */
/*                                                                     */
/*  WhatsApp's own rule: a business may write freely only within 24    */
/*  hours of the customer's last message. Outside that window only a   */
/*  template Meta has approved may be sent.                            */
/*                                                                     */
/*  This file holds no database or network code, so it is tested on   */
/*  its own (whatsapp.test.ts).                                        */
/* ------------------------------------------------------------------ */

export const WA_WINDOW_MS = 24 * 3600e3;
export const WA_TEXT_MAX = 4096;

export interface WaConfig {
  token: string;
  /** The number messages go out from when a chat has no `via` of its own: the first connected number. */
  phoneId: string;
  verify: string;
  secret: string;
  version: string;
  /** The approved template that opens a conversation, and its language code. */
  template: string;
  templateLang: string;
}

type Env = Record<string, string | undefined>;

const ENV_NAMES = {
  token: "WHATSAPP_TOKEN",
  phoneId: "WHATSAPP_PHONE_NUMBER_ID",
  verify: "WHATSAPP_VERIFY_TOKEN",
  secret: "WHATSAPP_APP_SECRET",
} as const;

export function readWaConfig(env: Env = process.env): WaConfig {
  const v = (k: string) => String(env[k] ?? "").trim();
  return {
    token: v(ENV_NAMES.token),
    phoneId: v(ENV_NAMES.phoneId),
    verify: v(ENV_NAMES.verify),
    secret: v(ENV_NAMES.secret),
    version: /^v\d{1,3}\.\d$/.test(v("WHATSAPP_API_VERSION")) ? v("WHATSAPP_API_VERSION") : "v23.0",
    template: v("WHATSAPP_TEMPLATE") || "hello_world",
    templateLang: v("WHATSAPP_TEMPLATE_LANG") || "en_US",
  };
}

/** The same things in plain words, for a workspace that connects WhatsApp under Settings (its verify token is made for it). */
const PLAIN_NAMES = {
  token: "access token",
  secret: "app secret",
  phoneId: "phone number",
} as const;

/**
 * What is set up: sending needs the token and number id; receiving needs the verify token and app secret.
 * `missing` names the server's env values, or with `plainWords` the Settings fields still to fill.
 */
export function waSetup(cfg: WaConfig, plainWords = false) {
  const names: Record<string, string> = plainWords ? PLAIN_NAMES : ENV_NAMES;
  const missing = Object.keys(names)
    .filter((k) => !cfg[k as keyof WaConfig])
    .map((k) => names[k]);
  return {
    sending: Boolean(cfg.token && cfg.phoneId),
    receiving: Boolean(cfg.verify && cfg.secret && cfg.phoneId),
    missing,
    template: cfg.template,
  };
}

/**
 * A phone number as WhatsApp ids it: country code and number, digits only.
 * South African local numbers (0..., or 9 digits) get 27 in front.
 */
export function waNumber(v: unknown): string {
  let d = String(v ?? "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0")) d = "27" + d.slice(1);
  else if (d.length === 9 && /^[678]/.test(d)) d = "27" + d;
  return d.length >= 10 && d.length <= 15 ? d : "";
}

/** True when Meta signed this exact body with the app secret (the X-Hub-Signature-256 header). */
export function checkSignature(raw: string, header: string | null | undefined, secret: string): boolean {
  if (!secret || !header || !header.startsWith("sha256=")) return false;
  const want = createHmac("sha256", secret).update(raw, "utf8").digest();
  const got = Buffer.from(header.slice(7), "hex");
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Compares two tokens (a webhook's verify token) without leaking how much of them matched. */
export function sameToken(a: string, b: string): boolean {
  if (!a || !b) return false;
  const h = (x: string) => createHash("sha256").update(x).digest();
  return timingSafeEqual(h(a), h(b));
}

/** A message's Firestore id: Meta's ids can hold "/" and "=", so they are hashed. */
export const msgKey = (wamid: string) => createHash("sha256").update(wamid).digest("hex").slice(0, 40);

export const cleanText = (v: unknown, max = WA_TEXT_MAX) =>
  String(v ?? "")
    .replace(/\r/g, "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b-\u001f]/g, "")
    .trim()
    .slice(0, max);

export const windowOpen = (lastInAt: unknown, now = Date.now()) =>
  typeof lastInAt === "number" && lastInAt > 0 && now - lastInAt < WA_WINDOW_MS;

export interface WaMedia {
  id: string;
  kind: string;
  mime: string;
}

export interface WaInbound {
  waId: string;
  name: string;
  id: string;
  at: number;
  type: string;
  text: string;
  media: WaMedia | null;
  /** The phone number id (ours) it came in on, so the reply goes out from the same number. */
  via: string;
}

export interface WaStatus {
  id: string;
  waId: string;
  status: "sent" | "delivered" | "read" | "failed";
  at: number;
  error: string;
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const list = (v: unknown): Obj[] => (Array.isArray(v) ? v.map(obj) : []);
const s = (v: unknown, max = 200) => cleanText(v, max);

const MEDIA_LABEL: Record<string, string> = {
  image: "Photo",
  video: "Video",
  audio: "Voice note",
  document: "Document",
  sticker: "Sticker",
};

/** The words to show for one incoming message, whatever its type, and its media if it has any. */
export function describeMessage(m: Obj): { text: string; media: WaMedia | null } {
  const type = s(m.type, 30);
  if (type === "text") return { text: s(obj(m.text).body, WA_TEXT_MAX), media: null };
  if (MEDIA_LABEL[type]) {
    const b = obj(m[type]);
    const caption = s(b.caption, 1000);
    const file = type === "document" ? s(b.filename, 120) : "";
    const label = `[${MEDIA_LABEL[type]}${file ? ": " + file : ""}]`;
    return { text: caption ? `${label} ${caption}` : label, media: s(b.id, 80) ? { id: s(b.id, 80), kind: type, mime: s(b.mime_type, 80) } : null };
  }
  if (type === "location") {
    const l = obj(m.location);
    const where = [s(l.name, 120), s(l.address, 200)].filter(Boolean).join(", ");
    const at = typeof l.latitude === "number" && typeof l.longitude === "number" ? ` (${l.latitude}, ${l.longitude})` : "";
    return { text: `[Location] ${where}${at}`.trim(), media: null };
  }
  if (type === "contacts") {
    const names = list(m.contacts).map((c) => s(obj(c.name).formatted_name, 80)).filter(Boolean);
    return { text: `[Contact card] ${names.join(", ")}`.trim(), media: null };
  }
  if (type === "button") return { text: s(obj(m.button).text, 200), media: null };
  if (type === "interactive") {
    const i = obj(m.interactive);
    return { text: s(obj(i.button_reply).title, 200) || s(obj(i.list_reply).title, 200) || "[Reply]", media: null };
  }
  if (type === "reaction") return { text: `Reacted ${s(obj(m.reaction).emoji, 10)}`.trim(), media: null };
  return { text: "[A message the desk cannot show yet: open WhatsApp on the phone]", media: null };
}

const STATUSES = new Set(["sent", "delivered", "read", "failed"]);

/**
 * The messages and receipts in one webhook delivery. Changes for a phone
 * number that is not ours (`phoneIds`: one id, or the workspace's list of
 * them) are left out. An empty id or list leaves nothing out.
 */
export function parseWebhook(
  body: unknown,
  phoneIds: string | Iterable<string>
): { messages: WaInbound[]; statuses: WaStatus[] } {
  const ours = new Set(typeof phoneIds === "string" ? (phoneIds ? [phoneIds] : []) : [...phoneIds].filter(Boolean));
  const messages: WaInbound[] = [];
  const statuses: WaStatus[] = [];
  const b = obj(body);
  if (b.object !== "whatsapp_business_account") return { messages, statuses };
  for (const entry of list(b.entry)) {
    for (const change of list(entry.changes)) {
      if (change.field !== "messages") continue;
      const v = obj(change.value);
      const via = s(obj(v.metadata).phone_number_id, 40);
      if (ours.size && !ours.has(via)) continue;
      const names = new Map(list(v.contacts).map((c) => [s(c.wa_id, 20), s(obj(c.profile).name, 80)]));
      for (const m of list(v.messages)) {
        const waId = waNumber(m.from);
        const id = s(m.id, 200);
        if (!waId || !id) continue;
        const at = Number(m.timestamp) * 1000;
        messages.push({
          waId,
          name: names.get(waId) || names.get(s(m.from, 20)) || "",
          id,
          at: Number.isFinite(at) && at > 0 ? at : Date.now(),
          type: s(m.type, 30),
          ...describeMessage(m),
          via,
        });
      }
      for (const st of list(v.statuses)) {
        const status = s(st.status, 20);
        const id = s(st.id, 200);
        const waId = waNumber(st.recipient_id);
        if (!STATUSES.has(status) || !id || !waId) continue;
        const at = Number(st.timestamp) * 1000;
        const err = list(st.errors)[0];
        statuses.push({
          id,
          waId,
          status: status as WaStatus["status"],
          at: Number.isFinite(at) && at > 0 ? at : Date.now(),
          error: err ? s(obj(err.error_data).details, 300) || s(err.message, 300) || s(err.title, 300) : "",
        });
      }
    }
  }
  return { messages, statuses };
}

/** A receipt only moves forward: sent, then delivered, then read. Failed always lands. */
const RANK: Record<string, number> = { sending: 0, sent: 1, delivered: 2, read: 3, failed: 9 };
export const statusMovesOn = (from: unknown, to: string) => (RANK[to] ?? 0) > (RANK[String(from)] ?? 0);

export function textMessage(to: string, body: string) {
  return { messaging_product: "whatsapp", recipient_type: "individual", to, type: "text", text: { preview_url: true, body } };
}

export function templateMessage(to: string, name: string, lang: string, params: string[] = []) {
  return {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "template",
    template: {
      name,
      language: { code: lang },
      ...(params.length ? { components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }] } : {}),
    },
  };
}

/** Meta's error, in words the team can act on. */
export function explainGraphError(status: number, body: unknown): string {
  const e = obj(obj(body).error);
  const code = Number(e.code);
  const detail = s(obj(e.error_data).details, 300) || s(e.message, 300);
  if (code === 190 || status === 401) return "The WhatsApp access token has expired or is wrong. Make a new permanent token in Meta Business and save it under Settings, Integrations, WhatsApp Business.";
  if (code === 131047) return "More than 24 hours since their last message: WhatsApp only allows a template now.";
  if (code === 131026) return "WhatsApp could not deliver to this number. It may not be on WhatsApp.";
  if (code === 132001) return "Meta has no approved template by that name and language. Check the opening template's name and language under Settings, Integrations, WhatsApp Business.";
  if (code === 131030) return "While the app is in test mode, Meta only sends to numbers added to its allowed list.";
  if (code === 4 || code === 80007 || code === 130429) return "WhatsApp is limiting how fast we send. Try again in a minute.";
  return detail ? `WhatsApp refused it: ${detail}` : `WhatsApp refused it (${status}).`;
}
