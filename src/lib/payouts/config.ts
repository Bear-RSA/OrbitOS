import { adminDb } from "@/lib/firebase/admin";
import { seal, unseal } from "@/lib/desk/seal";
import type { StitchCredentials } from "./stitch";

/* ------------------------------------------------------------------ */
/*  A workspace's own Stitch keys                                      */
/*                                                                     */
/*  OrbitOS is used by many studios, and each pays its team from its   */
/*  own Stitch account, so the keys are kept per workspace rather than */
/*  in the server's environment. The workspace owner enters them under */
/*  Settings, Integrations.                                            */
/*                                                                     */
/*  organizations/{orgId}/integrations/stitch has no rule in           */
/*  firestore.rules, so no browser can read it; only the Admin SDK     */
/*  here does. The secret is sealed (AES-256-GCM, lib/desk/seal) and   */
/*  opened only at the moment of calling Stitch. No page is ever sent  */
/*  it back: Settings sees whether one is saved and its last 4 chars.  */
/* ------------------------------------------------------------------ */

const PURPOSE = "stitch-payouts";

const ref = (orgId: string) => adminDb.collection("organizations").doc(orgId).collection("integrations").doc("stitch");

export interface StitchCheck {
  ok: boolean;
  at: string;
  message: string;
}

/** What Settings may see. */
export interface StitchSummary {
  clientId: string;
  secretSaved: boolean;
  /** The secret's last 4 characters, so the owner can tell which one is saved. */
  secretHint: string;
  /** Pay now sends money only while this is on. */
  enabled: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
  lastCheck: StitchCheck | null;
}

type Stored = {
  clientId?: string;
  secret?: string;
  secretHint?: string;
  enabled?: boolean;
  updatedAt?: string;
  updatedBy?: string;
  lastCheck?: StitchCheck;
};

async function read(orgId: string): Promise<Stored> {
  const snap = await ref(orgId).get();
  return snap.exists ? ((snap.data() ?? {}) as Stored) : {};
}

export async function readStitchSummary(orgId: string): Promise<StitchSummary> {
  const s = await read(orgId);
  return {
    clientId: s.clientId ?? "",
    secretSaved: Boolean(s.secret),
    secretHint: s.secretHint ?? "",
    enabled: s.enabled === true,
    updatedAt: s.updatedAt ?? null,
    updatedBy: s.updatedBy ?? null,
    lastCheck: s.lastCheck ?? null,
  };
}

/** The keys, opened, or null while they are incomplete or switched off (unless `evenIfOff`). */
export async function readStitchCredentials(orgId: string, evenIfOff = false): Promise<StitchCredentials | null> {
  const s = await read(orgId);
  if (!evenIfOff && s.enabled !== true) return null;
  const clientSecret = unseal(s.secret, PURPOSE);
  if (!s.clientId || !clientSecret) return null;
  return { clientId: s.clientId, clientSecret };
}

/** Whether Pay now should send money for this workspace. */
export async function stitchReady(orgId: string): Promise<boolean> {
  return (await readStitchCredentials(orgId)) !== null;
}

export const CLIENT_ID = /^[\w.:-]{6,200}$/;

/**
 * Saves the keys. A blank secret keeps the saved one, so the owner can
 * change the client id or switch payouts on and off without re-typing it.
 */
export async function saveStitch(
  orgId: string,
  input: { clientId: string; clientSecret?: string; enabled: boolean },
  by: string
): Promise<void> {
  const patch: Stored = {
    clientId: input.clientId,
    enabled: input.enabled,
    updatedAt: new Date().toISOString(),
    updatedBy: by,
  };
  const secret = (input.clientSecret ?? "").trim();
  if (secret) {
    patch.secret = seal(secret, PURPOSE);
    patch.secretHint = secret.slice(-4);
    // New keys have not been tried yet.
    await ref(orgId).set({ ...patch, lastCheck: null }, { merge: true });
    return;
  }
  await ref(orgId).set(patch, { merge: true });
}

export async function recordStitchCheck(orgId: string, check: StitchCheck): Promise<void> {
  await ref(orgId).set({ lastCheck: check }, { merge: true });
}

export async function removeStitch(orgId: string): Promise<void> {
  await ref(orgId).delete();
}
