"use server";

import { requireOwner } from "@/lib/auth/caller";
import {
  CLIENT_ID,
  readStitchCredentials,
  readStitchSummary,
  recordStitchCheck,
  removeStitch,
  saveStitch,
  type StitchSummary,
} from "@/lib/payouts/config";
import { StitchError, stitchToken } from "@/lib/payouts/stitch";
import {
  readPaymentsSummary,
  readPayfast,
  readYoco,
  removeProvider,
  savePayfast,
  saveYoco,
  setInvoiceProvider,
  type PaymentsSummary,
} from "@/lib/payments/config";
import { registerYocoWebhook, YocoError, yocoKeyMode } from "@/lib/payments/yoco";
import { getAppUrl } from "@/lib/utils/getAppUrl";

/* ------------------------------------------------------------------ */
/*  Settings, Integrations: the workspace's Stitch keys                */
/*                                                                     */
/*  Owner only. The secret goes in and never comes back out: these     */
/*  answer with a summary (lib/payouts/config).                        */
/* ------------------------------------------------------------------ */

type Result = { success: true; stitch: StitchSummary } | { success: false; error: string };

export async function getStitchSettingsAction(): Promise<Result> {
  const caller = await requireOwner();
  if (!caller.ok) return { success: false, error: caller.error };
  try {
    return { success: true, stitch: await readStitchSummary(caller.orgId) };
  } catch (err) {
    console.error("[Integrations] Could not read the Stitch settings:", err);
    return { success: false, error: "Could not load the Stitch settings." };
  }
}

export async function saveStitchSettingsAction(input: {
  clientId: string;
  clientSecret?: string;
  enabled: boolean;
}): Promise<Result> {
  const caller = await requireOwner();
  if (!caller.ok) return { success: false, error: caller.error };

  const clientId = String(input?.clientId ?? "").trim();
  const clientSecret = String(input?.clientSecret ?? "").trim();
  if (!CLIENT_ID.test(clientId)) return { success: false, error: "Paste the client id from your Stitch dashboard." };
  if (clientSecret && (clientSecret.length < 8 || clientSecret.length > 500)) {
    return { success: false, error: "That client secret does not look right." };
  }

  try {
    const before = await readStitchSummary(caller.orgId);
    if (!clientSecret && !before.secretSaved) return { success: false, error: "Paste the client secret too." };
    await saveStitch(caller.orgId, { clientId, clientSecret, enabled: input?.enabled === true }, caller.name);
    return { success: true, stitch: await readStitchSummary(caller.orgId) };
  } catch (err) {
    console.error("[Integrations] Could not save the Stitch settings:", err);
    return { success: false, error: "Could not save the Stitch settings." };
  }
}

/** Asks Stitch for a token with the saved keys: proves them without moving money. */
export async function testStitchAction(): Promise<Result> {
  const caller = await requireOwner();
  if (!caller.ok) return { success: false, error: caller.error };
  try {
    const creds = await readStitchCredentials(caller.orgId, true);
    if (!creds) return { success: false, error: "Save the client id and secret first." };
    let check;
    try {
      await stitchToken(creds);
      check = { ok: true, at: new Date().toISOString(), message: "Stitch accepted the keys." };
    } catch (err) {
      check = {
        ok: false,
        at: new Date().toISOString(),
        message: err instanceof StitchError ? err.message : "Could not reach Stitch.",
      };
    }
    await recordStitchCheck(caller.orgId, check);
    return { success: true, stitch: await readStitchSummary(caller.orgId) };
  } catch (err) {
    console.error("[Integrations] Could not test the Stitch keys:", err);
    return { success: false, error: "Could not test the keys." };
  }
}

export async function removeStitchAction(): Promise<Result> {
  const caller = await requireOwner();
  if (!caller.ok) return { success: false, error: caller.error };
  try {
    await removeStitch(caller.orgId);
    return { success: true, stitch: await readStitchSummary(caller.orgId) };
  } catch (err) {
    console.error("[Integrations] Could not remove the Stitch keys:", err);
    return { success: false, error: "Could not remove the keys." };
  }
}

/* ------------------------------------------------------------------ */
/*  Invoice payments: PayFast and Yoco (lib/payments/config)           */
/*                                                                     */
/*  Each workspace connects its own account and picks one for its      */
/*  invoices' Pay online links. Owner only; secrets go in, summaries   */
/*  come out.                                                          */
/* ------------------------------------------------------------------ */

type PayResult = { success: true; payments: PaymentsSummary; note?: string } | { success: false; error: string };

async function paymentsOf(orgId: string, note?: string): Promise<PayResult> {
  return { success: true, payments: await readPaymentsSummary(orgId), ...(note ? { note } : {}) };
}

export async function getPaymentsSettingsAction(): Promise<PayResult> {
  const caller = await requireOwner();
  if (!caller.ok) return { success: false, error: caller.error };
  try {
    return await paymentsOf(caller.orgId);
  } catch (err) {
    console.error("[Integrations] Could not read the payment settings:", err);
    return { success: false, error: "Could not load the payment settings." };
  }
}

export async function savePayfastAction(input: {
  merchantId: string;
  merchantKey?: string;
  passphrase?: string;
  sandbox: boolean;
}): Promise<PayResult> {
  const caller = await requireOwner();
  if (!caller.ok) return { success: false, error: caller.error };
  const merchantId = String(input?.merchantId ?? "").trim();
  const merchantKey = String(input?.merchantKey ?? "").trim();
  const passphrase = String(input?.passphrase ?? "").trim();
  if (!/^\d{6,12}$/.test(merchantId)) return { success: false, error: "The merchant id is the number on your PayFast dashboard." };
  if (merchantKey && !/^[a-z0-9]{8,40}$/i.test(merchantKey)) return { success: false, error: "That merchant key does not look right." };
  if (passphrase && (passphrase.length < 6 || passphrase.length > 100)) return { success: false, error: "The passphrase is 6 to 100 characters." };
  try {
    const before = await readPaymentsSummary(caller.orgId);
    if (!merchantKey && !before.payfast.keySaved) return { success: false, error: "Paste the merchant key too." };
    if (!passphrase && !before.payfast.passphraseSaved) {
      return { success: false, error: "Set a passphrase on your PayFast dashboard (Settings, Developer settings) and paste it here." };
    }
    await savePayfast(caller.orgId, { merchantId, merchantKey, passphrase, sandbox: input?.sandbox === true }, caller.name);
    return await paymentsOf(caller.orgId, "PayFast saved.");
  } catch (err) {
    console.error("[Integrations] Could not save PayFast:", err);
    return { success: false, error: "Could not save PayFast." };
  }
}

export async function saveYocoAction(input: { secretKey: string }): Promise<PayResult> {
  const caller = await requireOwner();
  if (!caller.ok) return { success: false, error: caller.error };
  const secretKey = String(input?.secretKey ?? "").trim();
  const mode = yocoKeyMode(secretKey);
  if (!mode) return { success: false, error: "Paste the secret key from the Yoco app: it starts sk_test_ or sk_live_." };
  try {
    // The webhook is how Yoco tells Orbit a payment went through. Its secret comes back once, so it is
    // registered with the key, and this call also proves the key works.
    let webhook: { id: string; secret: string } | null = null;
    let note = `Yoco saved, in ${mode} mode. Yoco will tell Orbit about each payment.`;
    try {
      webhook = await registerYocoWebhook(secretKey, `${getAppUrl().replace(/\/+$/, "")}/api/pay/yoco?o=${encodeURIComponent(caller.orgId)}`);
    } catch (err) {
      if (err instanceof YocoError && (err.status === 401 || err.status === 403)) return { success: false, error: err.message };
      note = `Yoco saved, in ${mode} mode, but its webhook could not be set up (${err instanceof Error ? err.message : "unknown"}). Payments are still confirmed when the client comes back from Yoco; save the key again later to retry.`;
    }
    await saveYoco(caller.orgId, { secretKey, webhook }, caller.name);
    return await paymentsOf(caller.orgId, note);
  } catch (err) {
    console.error("[Integrations] Could not save Yoco:", err);
    return { success: false, error: "Could not save Yoco." };
  }
}

export async function setInvoiceProviderAction(provider: string): Promise<PayResult> {
  const caller = await requireOwner();
  if (!caller.ok) return { success: false, error: caller.error };
  const p = provider === "payfast" || provider === "yoco" ? provider : "";
  try {
    if (p === "payfast" && !(await readPayfast(caller.orgId))) return { success: false, error: "Save your PayFast details first." };
    if (p === "yoco" && !(await readYoco(caller.orgId))) return { success: false, error: "Save your Yoco key first." };
    await setInvoiceProvider(caller.orgId, p, caller.name);
    return await paymentsOf(
      caller.orgId,
      p ? `Invoices now carry a Pay online link through ${p === "payfast" ? "PayFast" : "Yoco"}.` : "Invoices no longer take payments online."
    );
  } catch (err) {
    console.error("[Integrations] Could not choose the invoice provider:", err);
    return { success: false, error: "Could not change it." };
  }
}

export async function removePaymentProviderAction(provider: string): Promise<PayResult> {
  const caller = await requireOwner();
  if (!caller.ok) return { success: false, error: caller.error };
  if (provider !== "payfast" && provider !== "yoco") return { success: false, error: "Unknown provider." };
  try {
    await removeProvider(caller.orgId, provider);
    return await paymentsOf(caller.orgId, `${provider === "payfast" ? "PayFast" : "Yoco"} disconnected.`);
  } catch (err) {
    console.error("[Integrations] Could not remove a provider:", err);
    return { success: false, error: "Could not disconnect it." };
  }
}
