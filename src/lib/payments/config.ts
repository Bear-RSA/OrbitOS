import { adminDb } from "@/lib/firebase/admin";
import { planAllows, resolveOrgPlan } from "@/lib/auth/permissions";
import { seal, unseal } from "@/lib/desk/seal";
import type { PayfastMerchant } from "./payfast";
import { yocoKeyMode, type YocoMode } from "./yoco";

/* ------------------------------------------------------------------ */
/*  A workspace's own payment accounts, for clients paying invoices    */
/*                                                                     */
/*  Kept per workspace, like Stitch's keys (lib/payouts/config): each  */
/*  studio is paid into its own PayFast or Yoco account. The owner     */
/*  enters the keys under Settings, Integrations, and picks which one  */
/*  invoices are paid through.                                         */
/*                                                                     */
/*  organizations/{orgId}/integrations/{payfast|yoco|invoicePay} have  */
/*  no rule in firestore.rules, so no browser reads them. Secrets are  */
/*  sealed under their own purpose and opened only to call the         */
/*  provider. Settings only ever sees summaries.                       */
/* ------------------------------------------------------------------ */

export type InvoicePayProvider = "payfast" | "yoco";
export const INVOICE_PAY_PROVIDERS: InvoicePayProvider[] = ["payfast", "yoco"];

const doc = (orgId: string, name: string) =>
  adminDb.collection("organizations").doc(orgId).collection("integrations").doc(name);

const PF = "payfast-merchant";
const YOCO = "yoco-secret";
const YOCO_HOOK = "yoco-webhook";

type Any = Record<string, unknown>;
const read = async (orgId: string, name: string): Promise<Any> => {
  const s = await doc(orgId, name).get();
  return s.exists ? (s.data() ?? {}) : {};
};
const str = (v: unknown) => (typeof v === "string" ? v : "");
const hint = (v: string) => (v ? v.slice(-4) : "");

/* ---------------- what Settings sees ---------------- */

export interface PaymentsSummary {
  /** The provider invoices are paid through, or "" for none. */
  invoiceProvider: InvoicePayProvider | "";
  payfast: { merchantId: string; keySaved: boolean; keyHint: string; passphraseSaved: boolean; sandbox: boolean; updatedAt: string | null };
  yoco: { keySaved: boolean; keyHint: string; mode: YocoMode | null; webhook: boolean; updatedAt: string | null };
}

export async function readPaymentsSummary(orgId: string): Promise<PaymentsSummary> {
  const [pf, yo, choice] = await Promise.all([read(orgId, "payfast"), read(orgId, "yoco"), read(orgId, "invoicePay")]);
  const provider = str(choice.provider);
  return {
    invoiceProvider: INVOICE_PAY_PROVIDERS.includes(provider as InvoicePayProvider) ? (provider as InvoicePayProvider) : "",
    payfast: {
      merchantId: str(pf.merchantId),
      keySaved: Boolean(pf.merchantKey),
      keyHint: str(pf.keyHint),
      passphraseSaved: Boolean(pf.passphrase),
      sandbox: pf.sandbox === true,
      updatedAt: str(pf.updatedAt) || null,
    },
    yoco: {
      keySaved: Boolean(yo.secretKey),
      keyHint: str(yo.keyHint),
      mode: yo.mode === "test" || yo.mode === "live" ? yo.mode : null,
      webhook: Boolean(yo.webhookSecret),
      updatedAt: str(yo.updatedAt) || null,
    },
  };
}

/* ---------------- what the server uses ---------------- */

export async function readPayfast(orgId: string): Promise<PayfastMerchant | null> {
  const pf = await read(orgId, "payfast");
  const merchantKey = unseal(pf.merchantKey, PF);
  // PayFast signs with the passphrase when one is set on the account, and Orbit insists on one.
  const passphrase = unseal(pf.passphrase, PF);
  if (!/^\d{6,12}$/.test(str(pf.merchantId)) || !merchantKey || !passphrase) return null;
  return { merchantId: str(pf.merchantId), merchantKey, passphrase, sandbox: pf.sandbox === true };
}

export async function readYoco(orgId: string): Promise<{ secretKey: string; webhookSecret: string; mode: YocoMode } | null> {
  const yo = await read(orgId, "yoco");
  const secretKey = unseal(yo.secretKey, YOCO);
  const mode = yocoKeyMode(secretKey);
  if (!mode) return null;
  return { secretKey, webhookSecret: unseal(yo.webhookSecret, YOCO_HOOK), mode };
}

/** The provider invoices are paid through, when it is chosen and its keys are complete. */
export async function activeInvoiceProvider(orgId: string): Promise<InvoicePayProvider | null> {
  // Online payment is a Starter feature: on Free the invoice carries the bank details only.
  if (!planAllows(await resolveOrgPlan(orgId), "onlinePay")) return null;
  const choice = str((await read(orgId, "invoicePay")).provider);
  if (choice === "payfast") return (await readPayfast(orgId)) ? "payfast" : null;
  if (choice === "yoco") return (await readYoco(orgId)) ? "yoco" : null;
  return null;
}

/* ---------------- saving ---------------- */

/** Blank secrets keep the saved ones, so the owner can change one field without re-typing the rest. */
export async function savePayfast(
  orgId: string,
  input: { merchantId: string; merchantKey?: string; passphrase?: string; sandbox: boolean },
  by: string
): Promise<void> {
  const patch: Any = { merchantId: input.merchantId, sandbox: input.sandbox, updatedAt: new Date().toISOString(), updatedBy: by };
  if (input.merchantKey) {
    patch.merchantKey = seal(input.merchantKey, PF);
    patch.keyHint = hint(input.merchantKey);
  }
  if (input.passphrase) patch.passphrase = seal(input.passphrase, PF);
  await doc(orgId, "payfast").set(patch, { merge: true });
}

export async function saveYoco(
  orgId: string,
  input: { secretKey: string; webhook?: { id: string; secret: string } | null },
  by: string
): Promise<void> {
  await doc(orgId, "yoco").set(
    {
      secretKey: seal(input.secretKey, YOCO),
      keyHint: hint(input.secretKey),
      mode: yocoKeyMode(input.secretKey),
      webhookId: input.webhook?.id ?? "",
      webhookSecret: input.webhook ? seal(input.webhook.secret, YOCO_HOOK) : "",
      updatedAt: new Date().toISOString(),
      updatedBy: by,
    },
    { merge: true }
  );
}

export async function setInvoiceProvider(orgId: string, provider: InvoicePayProvider | "", by: string): Promise<void> {
  await doc(orgId, "invoicePay").set({ provider, updatedAt: new Date().toISOString(), updatedBy: by });
}

export async function removeProvider(orgId: string, provider: InvoicePayProvider): Promise<void> {
  await doc(orgId, provider).delete();
  const choice = str((await read(orgId, "invoicePay")).provider);
  if (choice === provider) await doc(orgId, "invoicePay").set({ provider: "" }, { merge: true });
}
