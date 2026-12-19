"use client";

import { useCallback, useEffect, useState } from "react";
import { Banknote, PlugZap, Save, Trash2 } from "lucide-react";

import {
  getStitchSettingsAction,
  removeStitchAction,
  saveStitchSettingsAction,
  testStitchAction,
} from "@/app/actions/integrations";
import type { StitchSummary } from "@/lib/payouts/config";
import { CardHeader, DashboardCard, StatusChip } from "@/components/dashboard/dashboard-card";
import { FormNotice, SettingsButton, SETTINGS_FIELD_CLASS } from "./settings-primitives";
import { InvoicePaymentsCards } from "./invoice-payments-cards";
import { WhatsAppCard } from "./whatsapp-card";

/* ------------------------------------------------------------------ */
/*  Integrations: services this workspace connects with its own keys   */
/*                                                                     */
/*  PayFast and Yoco take invoice payments (invoice-payments-cards).   */
/*  Stitch pays salaries: with it connected and switched on, Pay now   */
/*  under Payroll sends each person's net pay to their bank account.   */
/*  The secret is write-only here: the server keeps it sealed and only */
/*  ever says whether one is saved (lib/payouts/config).               */
/* ------------------------------------------------------------------ */

function when(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function IntegrationsSection() {
  const [stitch, setStitch] = useState<StitchSummary | null>(null);
  const [clientId, setClientId] = useState("");
  const [secret, setSecret] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState<"save" | "test" | "remove" | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const take = useCallback((s: StitchSummary) => {
    setStitch(s);
    setClientId(s.clientId);
    setEnabled(s.enabled);
    setSecret("");
  }, []);

  useEffect(() => {
    void getStitchSettingsAction().then((r) => (r.success ? take(r.stitch) : setError(r.error)));
  }, [take]);

  const run = async (kind: "save" | "test" | "remove") => {
    setBusy(kind);
    setError(null);
    setNotice(null);
    const r =
      kind === "save"
        ? await saveStitchSettingsAction({ clientId, clientSecret: secret, enabled })
        : kind === "test"
          ? await testStitchAction()
          : await removeStitchAction();
    if (r.success) {
      take(r.stitch);
      if (kind === "save") setNotice("Saved.");
      if (kind === "remove") setNotice("Stitch is disconnected. Pay now goes back to recording payments only.");
      if (kind === "test") (r.stitch.lastCheck?.ok ? setNotice : setError)(r.stitch.lastCheck?.message ?? "");
    } else {
      setError(r.error);
    }
    setConfirmRemove(false);
    setBusy(null);
  };

  const connected = Boolean(stitch?.clientId && stitch.secretSaved);
  const dirty = stitch !== null && (clientId !== stitch.clientId || secret !== "" || enabled !== stitch.enabled);
  const chip = !stitch
    ? { label: "…", tone: "neutral" as const }
    : !connected
      ? { label: "Not connected", tone: "neutral" as const }
      : stitch.lastCheck && !stitch.lastCheck.ok
        ? { label: "Keys refused", tone: "critical" as const }
        : stitch.enabled
          ? { label: "Paying salaries", tone: "positive" as const }
          : { label: "Connected, off", tone: "warning" as const };

  return (
    <div className="flex flex-col gap-6">
      <InvoicePaymentsCards />
      <DashboardCard interactive={false}>
        <CardHeader title="Stitch: pay salaries" icon={Banknote} meta={<StatusChip label={chip.label} tone={chip.tone} />} />

        <p className="mb-6 max-w-[62ch] text-[13px] font-light leading-relaxed text-ink-muted">
          Connect your Stitch account and Pay now, under Payroll, sends each person&apos;s net pay straight into
          their bank account. The payslip is marked paid once the money lands. Without Stitch, Pay now only records
          a payment you made from your bank. Get the client id and secret from your Stitch dashboard. Ask Stitch
          for payouts to be enabled on that client.
        </p>

        <div className="flex max-w-xl flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-[12px] text-ink-muted">
            Client id
            <input
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              placeholder="test-0c1d…"
              autoComplete="off"
              spellCheck={false}
              className={`${SETTINGS_FIELD_CLASS} h-10 font-mono text-[13px]`}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-[12px] text-ink-muted">
            Client secret
            <input
              type="password"
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              placeholder={stitch?.secretSaved ? `Saved, ending ${stitch.secretHint}. Leave blank to keep it.` : "Paste it here"}
              autoComplete="new-password"
              spellCheck={false}
              className={`${SETTINGS_FIELD_CLASS} h-10 font-mono text-[13px]`}
            />
          </label>
          <label className="flex cursor-pointer items-start gap-2 text-[13px] text-ink">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="mt-1 accent-current"
            />
            <span>
              Pay salaries through Stitch
              <span className="block text-[12px] font-light text-ink-muted">
                While this is off, Pay now records payments without moving money.
              </span>
            </span>
          </label>

          <div className="flex flex-wrap gap-3">
            <SettingsButton onClick={() => run("save")} busy={busy === "save"} disabled={!stitch || !dirty || busy !== null} icon={Save}>
              Save
            </SettingsButton>
            <SettingsButton
              variant="quiet"
              onClick={() => run("test")}
              busy={busy === "test"}
              disabled={!connected || dirty || busy !== null}
              icon={PlugZap}
            >
              Test connection
            </SettingsButton>
            {connected && (
              <SettingsButton
                variant="danger"
                onClick={() => (confirmRemove ? run("remove") : setConfirmRemove(true))}
                busy={busy === "remove"}
                disabled={busy !== null}
                icon={Trash2}
              >
                {confirmRemove ? "Press again to disconnect" : "Disconnect"}
              </SettingsButton>
            )}
          </div>
        </div>

        {stitch?.lastCheck && (
          <p className="mt-5 text-[12px] font-light text-ink-muted">
            Last tested {when(stitch.lastCheck.at)}: {stitch.lastCheck.message}
          </p>
        )}
        {stitch?.updatedAt && (
          <p className="mt-1 text-[12px] font-light text-ink-dim">
            Changed {when(stitch.updatedAt)}
            {stitch.updatedBy ? ` by ${stitch.updatedBy}` : ""}.
          </p>
        )}
        <FormNotice tone="error">{error}</FormNotice>
        <FormNotice tone="success">{notice}</FormNotice>
      </DashboardCard>
      <WhatsAppCard />
    </div>
  );
}
