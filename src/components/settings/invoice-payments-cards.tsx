"use client";

import { useEffect, useState } from "react";
import { CreditCard, Receipt, Save, Trash2, Wallet } from "lucide-react";

import {
  getPaymentsSettingsAction,
  removePaymentProviderAction,
  savePayfastAction,
  saveYocoAction,
  setInvoiceProviderAction,
} from "@/app/actions/integrations";
import type { PaymentsSummary } from "@/lib/payments/config";
import { CardHeader, DashboardCard, StatusChip } from "@/components/dashboard/dashboard-card";
import { FormNotice, SettingsButton, SETTINGS_FIELD_CLASS } from "./settings-primitives";
import { cn } from "@/lib/utils/classnames";

/* ------------------------------------------------------------------ */
/*  Settings, Integrations: getting paid on invoices                   */
/*                                                                     */
/*  The workspace connects its own PayFast and/or Yoco account and     */
/*  picks one: every sent invoice then carries a Pay online link       */
/*  (lib/payments/invoice-pay) and is marked paid when the money is    */
/*  confirmed. Secrets are write-only here (lib/payments/config).      */
/* ------------------------------------------------------------------ */

type Res = Awaited<ReturnType<typeof getPaymentsSettingsAction>>;

const FIELD = `${SETTINGS_FIELD_CLASS} h-10 font-mono text-[13px]`;
const LABEL = "flex flex-col gap-1.5 text-[12px] text-ink-muted";

export function InvoicePaymentsCards() {
  const [p, setP] = useState<PaymentsSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  const [pfId, setPfId] = useState("");
  const [pfKey, setPfKey] = useState("");
  const [pfPass, setPfPass] = useState("");
  const [pfSandbox, setPfSandbox] = useState(false);
  const [yoKey, setYoKey] = useState("");

  const take = (r: Res, clear = true) => {
    if (!r.success) {
      setError(r.error);
      return;
    }
    setP(r.payments);
    setPfId(r.payments.payfast.merchantId);
    setPfSandbox(r.payments.payfast.sandbox);
    if (clear) {
      setPfKey("");
      setPfPass("");
      setYoKey("");
    }
    if (r.note) setNotice(r.note);
  };

  useEffect(() => {
    void getPaymentsSettingsAction().then((r) => take(r));
  }, []);

  const run = async (name: string, fn: () => Promise<Res>) => {
    setBusy(name);
    setError(null);
    setNotice(null);
    setConfirm(null);
    take(await fn());
    setBusy(null);
  };

  const pfReady = Boolean(p?.payfast.merchantId && p.payfast.keySaved && p.payfast.passphraseSaved);
  const yoReady = Boolean(p?.yoco.keySaved);
  const chosen = p?.invoiceProvider ?? "";

  const choice = (value: "" | "payfast" | "yoco", label: string, ready: boolean) => (
    <button
      type="button"
      key={value || "none"}
      disabled={!p || busy !== null || (!ready && value !== "")}
      onClick={() => run("choose", () => setInvoiceProviderAction(value))}
      aria-pressed={chosen === value}
      className={cn(
        "h-10 rounded-xl px-4 text-[13px] ring-1 ring-inset transition-colors disabled:cursor-not-allowed disabled:opacity-40",
        chosen === value ? "bg-ink text-on-ink ring-transparent" : "bg-surface-control text-ink ring-line/[0.08] hover:bg-surface-hover"
      )}
    >
      {label}
    </button>
  );

  return (
    <>
      <DashboardCard interactive={false}>
        <CardHeader
          title="Getting paid on invoices"
          icon={Receipt}
          meta={<StatusChip label={chosen ? (chosen === "payfast" ? "PayFast" : "Yoco") : "Bank transfer only"} tone={chosen ? "positive" : "neutral"} />}
        />
        <p className="mb-5 max-w-[62ch] text-[13px] font-light leading-relaxed text-ink-muted">
          Choose how clients pay online. Every sent invoice then carries its own Pay online link: on the PDF, in the
          email and reminders, and in the client portal. The invoice is marked paid and the money goes on the money
          calendar as soon as the payment is confirmed. Bank details stay on the invoice either way.
        </p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Invoice payments">
          {choice("", "Bank transfer only", true)}
          {choice("payfast", "PayFast", pfReady)}
          {choice("yoco", "Yoco", yoReady)}
        </div>
        {!pfReady && !yoReady && p && (
          <p className="mt-3 text-[12px] font-light text-ink-dim">Connect PayFast or Yoco below to choose it.</p>
        )}
        <FormNotice tone="error">{error}</FormNotice>
        <FormNotice tone="success">{notice}</FormNotice>
      </DashboardCard>

      <DashboardCard interactive={false}>
        <CardHeader
          title="PayFast"
          icon={Wallet}
          meta={<StatusChip label={pfReady ? (p?.payfast.sandbox ? "Sandbox" : "Connected") : "Not connected"} tone={pfReady ? "positive" : "neutral"} />}
        />
        <p className="mb-5 max-w-[62ch] text-[13px] font-light leading-relaxed text-ink-muted">
          Card, Instant EFT, SnapScan and more, paid into your PayFast account. Find the merchant id and key on your
          PayFast dashboard under Settings, Developer settings, and set a passphrase there too.
        </p>
        <div className="flex max-w-xl flex-col gap-4">
          <label className={LABEL}>
            Merchant id
            <input value={pfId} onChange={(e) => setPfId(e.target.value)} inputMode="numeric" autoComplete="off" className={FIELD} />
          </label>
          <label className={LABEL}>
            Merchant key
            <input
              type="password"
              value={pfKey}
              onChange={(e) => setPfKey(e.target.value)}
              placeholder={p?.payfast.keySaved ? `Saved, ending ${p.payfast.keyHint}. Leave blank to keep it.` : "Paste it here"}
              autoComplete="new-password"
              className={FIELD}
            />
          </label>
          <label className={LABEL}>
            Passphrase
            <input
              type="password"
              value={pfPass}
              onChange={(e) => setPfPass(e.target.value)}
              placeholder={p?.payfast.passphraseSaved ? "Saved. Leave blank to keep it." : "The passphrase set on your PayFast dashboard"}
              autoComplete="new-password"
              className={FIELD}
            />
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-[13px] text-ink">
            <input type="checkbox" checked={pfSandbox} onChange={(e) => setPfSandbox(e.target.checked)} className="accent-current" />
            Sandbox account, for testing
          </label>
          <div className="flex flex-wrap gap-3">
            <SettingsButton
              onClick={() => run("pf", () => savePayfastAction({ merchantId: pfId, merchantKey: pfKey, passphrase: pfPass, sandbox: pfSandbox }))}
              busy={busy === "pf"}
              disabled={!p || busy !== null || !pfId.trim()}
              icon={Save}
            >
              Save
            </SettingsButton>
            {pfReady && (
              <SettingsButton
                variant="danger"
                onClick={() => (confirm === "pf" ? run("pfx", () => removePaymentProviderAction("payfast")) : setConfirm("pf"))}
                busy={busy === "pfx"}
                disabled={busy !== null}
                icon={Trash2}
              >
                {confirm === "pf" ? "Press again to disconnect" : "Disconnect"}
              </SettingsButton>
            )}
          </div>
        </div>
      </DashboardCard>

      <DashboardCard interactive={false}>
        <CardHeader
          title="Yoco"
          icon={CreditCard}
          meta={
            <StatusChip
              label={yoReady ? (p?.yoco.mode === "test" ? "Test mode" : "Connected") : "Not connected"}
              tone={yoReady ? (p?.yoco.webhook ? "positive" : "warning") : "neutral"}
            />
          }
        />
        <p className="mb-5 max-w-[62ch] text-[13px] font-light leading-relaxed text-ink-muted">
          Card and Instant EFT, paid into your Yoco account. In the Yoco app, open the Checkout API integration and copy
          the secret key: sk_test_ to try it out, sk_live_ to take real payments (Yoco asks you to verify your domain
          first). Saving it also tells Yoco to let Orbit know about each payment.
        </p>
        <div className="flex max-w-xl flex-col gap-4">
          <label className={LABEL}>
            Secret key
            <input
              type="password"
              value={yoKey}
              onChange={(e) => setYoKey(e.target.value)}
              placeholder={p?.yoco.keySaved ? `Saved (${p.yoco.mode}), ending ${p.yoco.keyHint}. Paste a new one to replace it.` : "sk_test_… or sk_live_…"}
              autoComplete="new-password"
              spellCheck={false}
              className={FIELD}
            />
          </label>
          {yoReady && !p?.yoco.webhook && (
            <p className="text-[12px] font-light text-ink-muted">
              Yoco&apos;s webhook is not set up, so a payment is confirmed when the client returns from Yoco. Save the key
              again to retry.
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <SettingsButton
              onClick={() => run("yo", () => saveYocoAction({ secretKey: yoKey }))}
              busy={busy === "yo"}
              disabled={!p || busy !== null || !yoKey.trim()}
              icon={Save}
            >
              Save
            </SettingsButton>
            {yoReady && (
              <SettingsButton
                variant="danger"
                onClick={() => (confirm === "yo" ? run("yox", () => removePaymentProviderAction("yoco")) : setConfirm("yo"))}
                busy={busy === "yox"}
                disabled={busy !== null}
                icon={Trash2}
              >
                {confirm === "yo" ? "Press again to disconnect" : "Disconnect"}
              </SettingsButton>
            )}
          </div>
        </div>
      </DashboardCard>
    </>
  );
}
