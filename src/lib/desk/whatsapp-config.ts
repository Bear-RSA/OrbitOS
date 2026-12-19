import { randomBytes } from "node:crypto";
import { adminDb } from "@/lib/firebase/admin";
import { planLimit, resolveOrgPlan } from "@/lib/auth/permissions";
import { isDeskOrg } from "./access-client";
import { seal, unseal } from "./seal";
import { readWaConfig, type WaConfig } from "./whatsapp";

/* ------------------------------------------------------------------ */
/*  A workspace's own WhatsApp Business connection                     */
/*                                                                     */
/*  Each business connects its own Meta app and number(s) under        */
/*  Settings, Integrations. Stored at                                  */
/*    organizations/{orgId}/integrations/whatsapp                      */
/*  which has no rule in firestore.rules, so only the Admin SDK here   */
/*  reads it. The access token and app secret are sealed (lib/desk/   */
/*  seal), each under its own purpose, and opened only on the server.  */
/*  Settings sees whether each is saved, and the token's last 4.       */
/*                                                                     */
/*  The verify token is made here, once, and shown to the owner: they  */
/*  paste it into Meta's webhook form with the callback URL            */
/*  /api/whatsapp/webhook/<orgId>.                                     */
/*                                                                     */
/*  How many numbers a workspace may connect is the plan's             */
/*  maxWhatsAppNumbers (0: not in the plan). MiraiStack's own          */
/*  workspace, with nothing saved here, keeps running on the server's  */
/*  WHATSAPP_* values as before.                                       */
/* ------------------------------------------------------------------ */

const TOKEN_PURPOSE = "whatsapp-token";
const SECRET_PURPOSE = "whatsapp-app-secret";

export const PHONE_ID = /^\d{8,20}$/;
const TEMPLATE = /^[a-z0-9_]{1,512}$/;
const TEMPLATE_LANG = /^[a-z]{2,3}(_[A-Za-z]{2,4})?$/;
/** No plan sells more than this many; it also bounds the checks with Meta on save. */
const MAX_NUMBERS = 20;

export const WA_NOT_IN_PLAN = "WhatsApp comes with the Growth and Business plans, or as an add-on on Starter.";

/** One connected number: Meta's phone number id, the number as people dial it, and the business name Meta verified. */
export interface WaLine {
  phoneId: string;
  display: string;
  name: string;
}

export interface OrgWa extends WaConfig {
  numbers: WaLine[];
  /** Where the details came from: Settings, the server's env values (home workspace only), or nowhere yet. */
  source: "workspace" | "env" | "none";
  /** Whether the plan includes WhatsApp. */
  included: boolean;
  /** How many numbers the plan allows: -1 no limit, 0 none. */
  limit: number;
}

/** What Settings may see. */
export interface WaSummary {
  orgId: string;
  included: boolean;
  limit: number;
  home: boolean;
  source: OrgWa["source"];
  tokenSaved: boolean;
  tokenHint: string;
  secretSaved: boolean;
  /** Not a secret from the owner: they paste it into Meta. It only lets Meta's handshake through. */
  verifyToken: string;
  numbers: WaLine[];
  template: string;
  templateLang: string;
  updatedAt: string | null;
  updatedBy: string | null;
}

type Stored = {
  token?: string;
  tokenHint?: string;
  appSecret?: string;
  verifyToken?: string;
  numbers?: unknown;
  template?: string;
  templateLang?: string;
  enabled?: boolean;
  updatedAt?: string;
  updatedBy?: string;
};

/** A workspace's details could not be saved; the message is for the owner. */
export class WaSetupError extends Error {}

const ref = (orgId: string) => adminDb.collection("organizations").doc(orgId).collection("integrations").doc("whatsapp");

async function read(orgId: string): Promise<Stored> {
  const snap = await ref(orgId).get();
  return snap.exists ? ((snap.data() ?? {}) as Stored) : {};
}

function lines(v: unknown): WaLine[] {
  if (!Array.isArray(v)) return [];
  const out: WaLine[] = [];
  for (const x of v) {
    const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
    const phoneId = String(o.phoneId ?? "");
    if (!PHONE_ID.test(phoneId) || out.some((l) => l.phoneId === phoneId)) continue;
    out.push({ phoneId, display: String(o.display ?? "").slice(0, 40), name: String(o.name ?? "").slice(0, 120) });
  }
  return out;
}

/**
 * The workspace's WhatsApp details, opened, with its plan applied: numbers
 * past the plan's limit are left out, and none at all when WhatsApp is not
 * in the plan.
 */
export async function readOrgWa(orgId: string, opts: { receiving?: boolean } = {}): Promise<OrgWa> {
  const [s, plan] = await Promise.all([read(orgId), resolveOrgPlan(orgId)]);
  const home = isDeskOrg(orgId);
  const limit = planLimit(plan, "maxWhatsAppNumbers");
  const included = home || limit !== 0;
  const env = readWaConfig();

  const token = s.enabled === false ? "" : unseal(s.token, TOKEN_PURPOSE);
  let cfg: Omit<OrgWa, "phoneId" | "included" | "limit">;
  if (token) {
    cfg = {
      source: "workspace",
      token,
      secret: unseal(s.appSecret, SECRET_PURPOSE),
      verify: s.verifyToken ?? "",
      version: env.version,
      template: s.template || "hello_world",
      templateLang: s.templateLang || "en_US",
      numbers: lines(s.numbers),
    };
  } else if (home && (env.token || env.phoneId)) {
    // MiraiStack's live setup, unchanged until its owner saves details in Settings.
    cfg = {
      ...env,
      source: "env",
      verify: s.verifyToken || env.verify,
      numbers: env.phoneId ? [{ phoneId: env.phoneId, display: "", name: "" }] : [],
    };
  } else {
    cfg = {
      source: "none",
      token: "",
      secret: "",
      verify: s.verifyToken ?? "",
      version: env.version,
      template: s.template || "hello_world",
      templateLang: s.templateLang || "en_US",
      numbers: [],
    };
  }

  // Receiving keeps every saved number whatever the plan: a workspace that moved down still gets
  // its customers' messages (they cost Orbit nothing), it just cannot answer until WhatsApp is back.
  const numbers = opts.receiving ? cfg.numbers : !included ? [] : limit > 0 ? cfg.numbers.slice(0, limit) : cfg.numbers;
  return { ...cfg, numbers, phoneId: numbers[0]?.phoneId ?? "", included, limit };
}

export async function readWaSummary(orgId: string): Promise<WaSummary> {
  const [s, cfg] = await Promise.all([read(orgId), readOrgWa(orgId)]);
  return {
    orgId,
    included: cfg.included,
    limit: cfg.limit,
    home: isDeskOrg(orgId),
    source: cfg.source,
    tokenSaved: Boolean(s.token),
    tokenHint: s.tokenHint ?? "",
    secretSaved: Boolean(s.appSecret),
    verifyToken: s.verifyToken ?? "",
    numbers: lines(s.numbers),
    template: s.template || "hello_world",
    templateLang: s.templateLang || "en_US",
    updatedAt: s.updatedAt ?? null,
    updatedBy: s.updatedBy ?? null,
  };
}

const newVerifyToken = () => randomBytes(24).toString("base64url");

/** Makes the workspace's verify token the first time it is needed, and keeps it after that. */
export async function ensureVerifyToken(orgId: string): Promise<string> {
  return adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref(orgId));
    const have = snap.exists ? String(snap.data()?.verifyToken ?? "") : "";
    if (have) return have;
    const made = newVerifyToken();
    tx.set(ref(orgId), { verifyToken: made }, { merge: true });
    return made;
  });
}

type Fetch = typeof fetch;

function graphError(body: unknown): { code: number; detail: string } {
  const e = ((body as { error?: Record<string, unknown> } | null)?.error ?? {}) as Record<string, unknown>;
  const data = (e.error_data ?? {}) as Record<string, unknown>;
  return { code: Number(e.code), detail: String(data.details || e.message || "").slice(0, 300) };
}

/** Asks Meta about one number with the token: proves both, and gives the number as people dial it. */
export async function checkWaNumber(version: string, token: string, phoneId: string, fetchImpl: Fetch = fetch): Promise<WaLine> {
  let res: Response;
  try {
    res = await fetchImpl(
      `https://graph.facebook.com/${version}/${encodeURIComponent(phoneId)}?fields=display_phone_number,verified_name`,
      { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000) }
    );
  } catch {
    throw new WaSetupError("Could not reach Meta to check the details. Try again in a minute.");
  }
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) {
    const { code, detail } = graphError(body);
    if (code === 190 || res.status === 401) {
      throw new WaSetupError(`Meta refused the access token${detail ? `: ${detail}` : "."} Make a System User permanent token and paste it again.`);
    }
    throw new WaSetupError(
      `Meta did not accept phone number id ${phoneId} with this token${detail ? `: ${detail}` : "."} Check the id under WhatsApp, API Setup, and that the token's System User has the WhatsApp account assigned.`
    );
  }
  const b = (body ?? {}) as { display_phone_number?: unknown; verified_name?: unknown };
  return {
    phoneId,
    display: String(b.display_phone_number ?? "").slice(0, 40),
    name: String(b.verified_name ?? "").slice(0, 120),
  };
}

export interface WaSaveInput {
  token?: string;
  appSecret?: string;
  numbers: string[];
  template?: string;
  templateLang?: string;
}

/**
 * Checks and saves the workspace's details. A blank token or app secret
 * keeps the saved one. Every number is checked with Meta first; nothing is
 * saved if Meta refuses any of them or the plan does not allow that many.
 */
export async function saveOrgWa(orgId: string, input: WaSaveInput, by: string, fetchImpl: Fetch = fetch): Promise<void> {
  const ids = [...new Set((input.numbers ?? []).map((n) => String(n ?? "").replace(/\s/g, "")).filter(Boolean))];
  const bad = ids.find((id) => !PHONE_ID.test(id));
  if (bad) throw new WaSetupError(`"${bad.slice(0, 30)}" is not a phone number id: it is 8 to 20 digits, under WhatsApp, API Setup in your Meta app.`);
  if (!ids.length) throw new WaSetupError("Add the phone number id of at least one WhatsApp number.");
  if (ids.length > MAX_NUMBERS) throw new WaSetupError(`At most ${MAX_NUMBERS} numbers.`);

  const plan = await resolveOrgPlan(orgId);
  const limit = isDeskOrg(orgId) ? -1 : planLimit(plan, "maxWhatsAppNumbers");
  if (limit === 0) throw new WaSetupError(WA_NOT_IN_PLAN);
  if (limit > 0 && ids.length > limit) {
    throw new WaSetupError(`Your plan includes ${limit} WhatsApp number${limit === 1 ? "" : "s"}. Remove one, or upgrade or add a number on the pricing page.`);
  }

  const newToken = String(input.token ?? "").trim();
  const newSecret = String(input.appSecret ?? "").trim();
  if (newToken && (/\s/.test(newToken) || newToken.length < 20 || newToken.length > 2000)) throw new WaSetupError("That access token does not look right.");
  if (newSecret && !/^[\w-]{16,200}$/.test(newSecret)) throw new WaSetupError("That app secret does not look right: copy it from App settings, Basic.");
  const template = String(input.template ?? "").trim() || "hello_world";
  const templateLang = String(input.templateLang ?? "").trim() || "en_US";
  if (!TEMPLATE.test(template)) throw new WaSetupError("A template name is lower-case letters, numbers and underscores, as Meta shows it.");
  if (!TEMPLATE_LANG.test(templateLang)) throw new WaSetupError("The template language is a code such as en_US or en.");

  const s = await read(orgId);
  const token = newToken || unseal(s.token, TOKEN_PURPOSE);
  const secret = newSecret || unseal(s.appSecret, SECRET_PURPOSE);
  if (!token) throw new WaSetupError("Paste the permanent access token.");
  if (!secret) throw new WaSetupError("Paste the app secret too: Meta signs every message with it, and Orbit refuses anything unsigned.");

  const version = readWaConfig().version;
  const numbers: WaLine[] = [];
  for (const id of ids) numbers.push(await checkWaNumber(version, token, id, fetchImpl));

  const patch: Stored = {
    numbers,
    template,
    templateLang,
    enabled: true,
    verifyToken: s.verifyToken || newVerifyToken(),
    updatedAt: new Date().toISOString(),
    updatedBy: by,
  };
  if (newToken) {
    patch.token = seal(newToken, TOKEN_PURPOSE);
    patch.tokenHint = newToken.slice(-4);
  }
  if (newSecret) patch.appSecret = seal(newSecret, SECRET_PURPOSE);
  await ref(orgId).set(patch, { merge: true });
}

/** Disconnects: forgets the token, secret and numbers. The verify token stays, so Meta's webhook form needs no change on reconnecting. */
export async function removeOrgWa(orgId: string): Promise<void> {
  const s = await read(orgId);
  if (s.verifyToken) await ref(orgId).set({ verifyToken: s.verifyToken });
  else await ref(orgId).delete();
}
