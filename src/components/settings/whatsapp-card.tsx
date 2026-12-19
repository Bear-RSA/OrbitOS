"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Check, Copy, MessageCircle, Plus, Save, Trash2, X } from "lucide-react";

import { getWhatsAppSettingsAction, removeWhatsAppAction, saveWhatsAppSettingsAction } from "@/app/actions/integrations";
import type { WaSummary } from "@/lib/desk/whatsapp-config";
import { CardHeader, DashboardCard, StatusChip } from "@/components/dashboard/dashboard-card";
import { FormNotice, SettingsButton, SETTINGS_FIELD_CLASS } from "./settings-primitives";

/* ------------------------------------------------------------------ */
/*  Settings, Integrations: WhatsApp Business                          */
/*                                                                     */
/*  The workspace connects its own Meta app and number(s) to the desk's */
/*  shared WhatsApp inbox. The token and app secret are write-only     */
/*  here (lib/desk/whatsapp-config); the callback URL and verify token */
/*  are shown so the owner can paste them into Meta. How many numbers  */
/*  is the plan's to say.                                              */
/* ------------------------------------------------------------------ */

type Res = Awaited<ReturnType<typeof getWhatsAppSettingsAction>>;

const FIELD = `${SETTINGS_FIELD_CLASS} h-10 font-mono text-[13px]`;
const LABEL = "flex flex-col gap-1.5 text-[12px] text-ink-muted";

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className={LABEL}>
      {label}
      <div className="flex gap-2">
        <input readOnly value={value} onFocus={(e) => e.currentTarget.select()} className={FIELD} aria-label={label} />
        <SettingsButton variant="quiet" onClick={copy} disabled={!value} icon={copied ? Check : Copy}>
          {copied ? "Copied" : "Copy"}
        </SettingsButton>
      </div>
    </div>
  );
}

export function WhatsAppCard() {
  const [wa, setWa] = useState<WaSummary | null>(null);
  const [token, setToken] = useState("");
  const [secret, setSecret] = useState("");
  const [numbers, setNumbers] = useState<string[]>([""]);
  const [template, setTemplate] = useState("hello_world");
  const [templateLang, setTemplateLang] = useState("en_US");
  const [origin, setOrigin] = useState("");
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const take = useCallback((r: Res) => {
    if (!r.success) {
      setError(r.error);
      return;
    }
    const w = r.whatsapp;
    setWa(w);
    setToken("");
    setSecret("");
    setNumbers(w.numbers.length ? w.numbers.map((n) => n.phoneId) : [""]);
    setTemplate(w.template);
    setTemplateLang(w.templateLang);
    if (r.note) setNotice(r.note);
  }, []);

  useEffect(() => {
    setOrigin((process.env.NEXT_PUBLIC_APP_URL || window.location.origin).replace(/\/+$/, ""));
    void getWhatsAppSettingsAction().then((r) => take(r));
  }, [take]);

  const run = async (kind: "save" | "remove") => {
    setBusy(kind);
    setError(null);
    setNotice(null);
    take(
      kind === "save"
        ? await saveWhatsAppSettingsAction({ token, appSecret: secret, numbers, template, templateLang })
        : await removeWhatsAppAction()
    );
    setConfirmRemove(false);
    setBusy(null);
  };

  const limit = wa?.limit ?? 0;
  const included = wa?.included ?? false;
  const connected = Boolean(wa?.tokenSaved && wa.secretSaved && wa.numbers.length);
  const canAdd = included && (limit < 0 || numbers.length < limit);
  const callback = wa ? `${origin}/api/whatsapp/webhook/${wa.orgId}` : "";

  const chip = !wa
    ? { label: "…", tone: "neutral" as const }
    : !included
      ? { label: "Not in your plan", tone: "neutral" as const }
      : connected
        ? { label: `${wa.numbers.length} number${wa.numbers.length === 1 ? "" : "s"} connected`, tone: "positive" as const }
        : wa.source === "env"
          ? { label: "Server settings", tone: "positive" as const }
          : { label: "Not connected", tone: "neutral" as const };

  const setNumber = (i: number, v: string) => setNumbers((ns) => ns.map((n, j) => (j === i ? v.replace(/\D/g, "") : n)));

  return (
    <DashboardCard interactive={false}>
      <CardHeader title="WhatsApp Business" icon={MessageCircle} meta={<StatusChip label={chip.label} tone={chip.tone} />} />
      <p className="mb-5 max-w-[62ch] text-[13px] font-light leading-relaxed text-ink-muted">
        Connect your own WhatsApp Business number to the desk&apos;s shared inbox. Customers&apos; messages land in the
        WhatsApp inbox, matched to their lead, and your team replies from the same number. Uses Meta&apos;s WhatsApp
        Cloud API; Meta bills conversations to your own Meta account.
      </p>

      {wa && !included ? (
        <p className="max-w-[62ch] text-[13px] text-ink">
          WhatsApp comes with the Growth and Business plans, or as an add-on on Starter.{" "}
          <Link href="/pricing" className="underline underline-offset-2">
            See the plans
          </Link>
          .
        </p>
      ) : (
        <div className="flex max-w-xl flex-col gap-5">
          <p className="text-[12px] text-ink-muted">
            {limit < 0 ? "Your plan has no limit on numbers." : `Your plan includes ${limit} number${limit === 1 ? "" : "s"}.`}
            {wa?.source === "env" && " This workspace runs on the server's WhatsApp settings until you save your own here."}
          </p>

          <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-[12px] font-light leading-relaxed text-ink-muted">
            <li>In Meta for Developers, open your app (type Business) and add WhatsApp. WhatsApp, API Setup shows each number&apos;s phone number ID.</li>
            <li>
              In Meta Business settings, make a System User, assign it the app and your WhatsApp account, and generate a
              permanent token with whatsapp_business_messaging and whatsapp_business_management.
            </li>
            <li>Copy the app secret from App settings, Basic.</li>
            <li>
              Under WhatsApp, Configuration, paste the callback URL and verify token below, press Verify and save, then
              subscribe to the &quot;messages&quot; field.
            </li>
            <li>Paste the token, app secret and phone number ID(s) here and press Save: Orbit checks them with Meta.</li>
          </ol>

          <CopyRow label="Callback URL" value={callback} />
          <CopyRow label="Verify token" value={wa?.verifyToken ?? ""} />

          <label className={LABEL}>
            Permanent access token
            <input
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder={wa?.tokenSaved ? `Saved, ending ${wa.tokenHint}. Leave blank to keep it.` : "Paste it here"}
              autoComplete="new-password"
              spellCheck={false}
              className={FIELD}
            />
          </label>
          <label className={LABEL}>
            App secret
            <input
              type="password"
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              placeholder={wa?.secretSaved ? "Saved. Leave blank to keep it." : "From App settings, Basic"}
              autoComplete="new-password"
              spellCheck={false}
              className={FIELD}
            />
          </label>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-[12px] text-ink-muted">Phone number ID{limit === 1 ? "" : "s"}</legend>
            {numbers.map((n, i) => {
              const known = wa?.numbers.find((x) => x.phoneId === n);
              return (
                <div key={i} className="flex flex-col gap-1">
                  <div className="flex gap-2">
                    <input
                      value={n}
                      onChange={(e) => setNumber(i, e.target.value)}
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="e.g. 106540352242922"
                      aria-label={`Phone number ID ${i + 1}`}
                      className={FIELD}
                    />
                    {numbers.length > 1 && (
                      <SettingsButton
                        variant="quiet"
                        onClick={() => setNumbers((ns) => ns.filter((_, j) => j !== i))}
                        icon={X}
                        disabled={busy !== null}
                      >
                        Remove
                      </SettingsButton>
                    )}
                  </div>
                  {known && (known.display || known.name) && (
                    <span className="text-[12px] font-light text-ink-dim">
                      {[known.display, known.name].filter(Boolean).join(" · ")}
                    </span>
                  )}
                </div>
              );
            })}
            {canAdd && (
              <div>
                <SettingsButton variant="quiet" onClick={() => setNumbers((ns) => [...ns, ""])} icon={Plus} disabled={busy !== null}>
                  Add a number
                </SettingsButton>
              </div>
            )}
          </fieldset>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[2fr_1fr]">
            <label className={LABEL}>
              Opening template
              <input value={template} onChange={(e) => setTemplate(e.target.value)} autoComplete="off" spellCheck={false} className={FIELD} />
            </label>
            <label className={LABEL}>
              Language
              <input value={templateLang} onChange={(e) => setTemplateLang(e.target.value)} autoComplete="off" spellCheck={false} className={FIELD} />
            </label>
          </div>
          <p className="-mt-3 text-[12px] font-light text-ink-dim">
            The approved template that starts a conversation, or reopens one after 24 hours. Meta&apos;s hello_world only
            reaches test numbers.
          </p>

          <div className="flex flex-wrap gap-3">
            <SettingsButton
              onClick={() => run("save")}
              busy={busy === "save"}
              disabled={!wa || busy !== null || !numbers.some((n) => n.trim())}
              icon={Save}
            >
              Save
            </SettingsButton>
            {(wa?.tokenSaved || wa?.secretSaved || (wa?.numbers.length ?? 0) > 0) && (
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
      )}

      <FormNotice tone="error">{error}</FormNotice>
      <FormNotice tone="success">{notice}</FormNotice>
    </DashboardCard>
  );
}
