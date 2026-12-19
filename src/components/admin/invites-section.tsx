"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Mail, RotateCw, Send, UserPlus, X } from "lucide-react";

import {
  createInviteAction,
  createLoginAction,
  listPendingInvitesAction,
  resendInviteAction,
  revokeInviteAction,
  type PendingInvite,
} from "@/app/actions/invites";
import { Button } from "@/components/ui/button";
import { DialogNotice } from "@/components/ui/dialog-parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AccessGrant } from "@/lib/access/pages";
import { ADMIN_LOCKED_ERROR } from "@/lib/internal-management/rules";
import { cn } from "@/lib/utils/classnames";

import { AccessPicker } from "./access-picker";

/* ------------------------------------------------------------------ */
/*  Invites, in Admin Tools                                            */
/*                                                                     */
/*  The only place anyone is brought into the workspace. Sending,      */
/*  then everything still waiting: copy the link, send it again with   */
/*  a fresh seven days, or withdraw it. Every action re-checks the     */
/*  Admin Tools unlock on the server.                                  */
/* ------------------------------------------------------------------ */

const DAY_MS = 24 * 60 * 60 * 1000;

type Notice = { tone: "green" | "amber" | "red"; text: string } | null;

function expiryLabel(invite: PendingInvite): string {
  if (invite.expired) return "Expired";
  const days = Math.ceil((new Date(invite.expiresAt).getTime() - Date.now()) / DAY_MS);
  if (days <= 1) return "Expires within a day";
  return `Expires in ${days} days`;
}

export function InvitesSection({
  className,
  heading,
  salesDesk,
  onLocked,
}: {
  className?: string;
  heading: React.ReactNode;
  /** Whether this workspace has the sales desk to give. */
  salesDesk: boolean;
  onLocked: () => void;
}) {
  const [invites, setInvites] = useState<PendingInvite[] | null>(null);
  const [email, setEmail] = useState("");
  // "invite": they sign up from a link. "login": the admin makes their login now.
  const [mode, setMode] = useState<"invite" | "login">("invite");
  const [name, setName] = useState("");
  // The set-your-password link of a login whose email didn't send, to copy and pass on.
  const [setupLink, setSetupLink] = useState<string | null>(null);
  const [access, setAccess] = useState<AccessGrant | null>(null);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  // Which row is busy, and with what: "resend-<id>" or "revoke-<id>".
  const [busy, setBusy] = useState<string | null>(null);
  // The row asking "withdraw this invite?" before it does.
  const [confirming, setConfirming] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  /** Relocks on the locked error; otherwise returns the message to show. */
  const failed = useCallback(
    (error: string): Notice => {
      if (error === ADMIN_LOCKED_ERROR) {
        onLocked();
        return null;
      }
      return { tone: "red", text: error };
    },
    [onLocked]
  );

  const load = useCallback(async () => {
    const result = await listPendingInvitesAction();
    if (!result.success) {
      setNotice(failed(result.error));
      setInvites([]);
      return;
    }
    setInvites(result.invites);
  }, [failed]);

  useEffect(() => {
    void load();
  }, [load]);

  const createLogin = async () => {
    const address = email.trim();
    if (!address || !access || name.trim().length < 2) return;
    setSending(true);
    setNotice(null);
    setSetupLink(null);
    const result = await createLoginAction({ name: name.trim(), email: address, access });
    setSending(false);
    if (!result.success) {
      setNotice(failed(result.error ?? "Couldn't create the login. Try again."));
      return;
    }
    setEmail("");
    setName("");
    setAccess(null);
    if (result.emailSent) {
      setNotice({ tone: "green", text: `Login created for ${result.email}. They've been emailed a link to choose their password.` });
    } else {
      setSetupLink(result.setupLink ?? null);
      setNotice({
        tone: "amber",
        text: result.setupLink
          ? `Login created for ${result.email}, but the email didn't send. Copy their set-password link below and send it to them yourself. It works for an hour; after that they can use "Forgot password" on the sign-in page.`
          : `Login created for ${result.email}, but the email didn't send. Ask them to open the sign-in page, choose "Forgot password" and enter their email.`,
      });
    }
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "login") return createLogin();
    const address = email.trim();
    if (!address || !access) return;
    setSending(true);
    setNotice(null);
    setSetupLink(null);
    const result = await createInviteAction({ email: address, access });
    setSending(false);
    if (!result.success) {
      setNotice(failed(result.error ?? "Couldn't create the invite. Try again."));
      return;
    }
    setEmail("");
    // The next hire gets their own choice, not a copy of this one.
    setAccess(null);
    setNotice(
      result.emailSent
        ? { tone: "green", text: `Invite sent to ${result.email}.` }
        : {
            tone: "amber",
            text: `The invite for ${result.email} is ready, but the email didn't send. Copy its link below and send it yourself.`,
          }
    );
    await load();
  };

  const copy = async (invite: PendingInvite) => {
    try {
      await navigator.clipboard.writeText(invite.inviteLink);
      setCopied(invite.id);
      setTimeout(() => setCopied((c) => (c === invite.id ? null : c)), 2000);
    } catch {
      setNotice({ tone: "amber", text: "Couldn't copy. Your browser blocked the clipboard." });
    }
  };

  const resend = async (invite: PendingInvite) => {
    setBusy(`resend-${invite.id}`);
    setNotice(null);
    const result = await resendInviteAction({ inviteId: invite.id });
    setBusy(null);
    if (!result.success) {
      setNotice(failed(result.error));
      return;
    }
    setNotice(
      result.emailSent
        ? { tone: "green", text: `Sent again to ${invite.email}. The link works for another 7 days.` }
        : {
            tone: "amber",
            text: `The link for ${invite.email} works for another 7 days, but the email didn't send. Copy the link and send it yourself.`,
          }
    );
    await load();
  };

  const revoke = async (invite: PendingInvite) => {
    setBusy(`revoke-${invite.id}`);
    setNotice(null);
    const result = await revokeInviteAction({ inviteId: invite.id });
    setBusy(null);
    setConfirming(null);
    if (!result.success) {
      setNotice(failed(result.error));
      return;
    }
    setNotice({ tone: "green", text: `Withdrew the invite for ${invite.email}. Its link no longer works.` });
    await load();
  };

  const pendingCount = invites?.length ?? 0;

  return (
    <section className={cn(className, "flex flex-col gap-4")}>
      {heading}
      <p className="max-w-2xl text-[13px] leading-relaxed text-ink-dim">
        Only Internal Management brings people into the workspace. Each link works for 7 days, and only for the
        address it was sent to. Their access is ready when they join, and you can change it later under Access.
      </p>

      <form onSubmit={send} className="flex flex-col gap-5 sm:max-w-xl">
        <div role="radiogroup" aria-label="How they join" className="flex flex-wrap gap-2">
          {([
            ["invite", "Send an invite", "They sign up from a link in their email."],
            ["login", "Create their login", "You make the login now; they get an email to choose their password."],
          ] as const).map(([key, label, hint]) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={mode === key}
              title={hint}
              onClick={() => {
                setMode(key);
                setNotice(null);
                setSetupLink(null);
              }}
              disabled={sending}
              className={cn(
                "rounded-full px-4 py-2 text-[13px] ring-1 ring-inset transition-colors duration-quick",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus",
                mode === key
                  ? "bg-[rgb(var(--tint)/0.2)] text-[rgb(var(--tint))] ring-[rgb(var(--tint)/0.5)]"
                  : "text-ink-muted ring-line/[0.12] hover:bg-surface-hover hover:text-ink"
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="-mt-2 text-[12px] text-ink-dim">
          {mode === "login"
            ? "For someone who won't sign up themselves. Their login is in the workspace straight away, and they get an email to choose their own password. You never see or set it."
            : "They sign up from the link with the address it was sent to."}
        </p>
        {mode === "login" && (
          <div className="flex flex-col gap-2.5">
            <Label htmlFor="admin-login-name">Full name</Label>
            <Input
              id="admin-login-name"
              required
              autoComplete="off"
              placeholder="Their full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={sending}
            />
          </div>
        )}
        <div className="flex flex-col gap-2.5">
          <Label htmlFor="admin-invite-email">Email address</Label>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-dim"
              aria-hidden
            />
            <Input
              id="admin-invite-email"
              type="email"
              required
              autoComplete="off"
              placeholder="name@studio.co.za"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={sending}
              className="pl-11"
            />
          </div>
        </div>
        <AccessPicker value={access} onChange={setAccess} salesDesk={salesDesk} disabled={sending} />
        {mode === "login" ? (
          <Button type="submit" className="self-start" isLoading={sending} disabled={sending || !email.trim() || name.trim().length < 2 || !access}>
            {!sending && <UserPlus className="h-3.5 w-3.5" aria-hidden />}
            {sending ? "Creating…" : "Create login"}
          </Button>
        ) : (
          <Button type="submit" className="self-start" isLoading={sending} disabled={sending || !email.trim() || !access}>
            {!sending && <Send className="h-3.5 w-3.5" aria-hidden />}
            {sending ? "Sending…" : "Send invite"}
          </Button>
        )}
      </form>

      {notice && (
        <DialogNotice tone={notice.tone}>
          <span role={notice.tone === "red" ? undefined : "status"}>{notice.text}</span>
          {setupLink && (
            <Button
              variant="ghost"
              className="mt-2"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(setupLink);
                  setCopied("setup");
                  setTimeout(() => setCopied((c) => (c === "setup" ? null : c)), 2000);
                } catch {
                  setNotice({ tone: "amber", text: `Couldn't copy. Your browser blocked the clipboard. The link: ${setupLink}` });
                }
              }}
            >
              {copied === "setup" ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
              {copied === "setup" ? "Copied" : "Copy set-password link"}
            </Button>
          )}
        </DialogNotice>
      )}

      <div className="flex flex-col gap-1 pt-2">
        <h3 className="text-[13px] text-ink">
          Waiting to join
          {pendingCount > 0 && <span className="ml-2 font-mono text-[11px] tabular-nums text-ink-muted">{pendingCount}</span>}
        </h3>

        {invites === null ? (
          <p className="py-3 text-[12px] text-ink-dim">Loading invites…</p>
        ) : invites.length === 0 ? (
          <p className="py-3 text-[12px] text-ink-dim">No one is waiting. New invites show here until they&apos;re accepted.</p>
        ) : (
          <ul className="divide-y divide-line/[0.06]">
            {invites.map((invite) => {
              const rowBusy = busy !== null && busy.endsWith(invite.id);
              return (
                <li key={invite.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="truncate text-[14px] text-ink">{invite.email}</p>
                    <p className="truncate text-[12px] text-ink-dim">
                      Sent by {invite.inviterName} ·{" "}
                      <span className={invite.expired ? "text-orbit-amber" : undefined}>{expiryLabel(invite)}</span>
                    </p>
                    <p className="truncate text-[12px] text-ink-dim">{invite.access}</p>
                  </div>

                  {confirming === invite.id ? (
                    <div className="flex items-center gap-2">
                      <span className="text-[12px] text-ink-muted">Withdraw this invite?</span>
                      <Button
                        variant="ghost"
                        className="text-orbit-red hover:bg-orbit-red/10 hover:text-orbit-red"
                        isLoading={busy === `revoke-${invite.id}`}
                        disabled={rowBusy}
                        onClick={() => revoke(invite)}
                      >
                        Withdraw
                      </Button>
                      <Button variant="ghost" disabled={rowBusy} onClick={() => setConfirming(null)}>
                        Keep
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1">
                      {!invite.expired && (
                        <Button variant="ghost" onClick={() => copy(invite)} disabled={rowBusy}>
                          {copied === invite.id ? (
                            <Check className="h-3.5 w-3.5 text-orbit-green" aria-hidden />
                          ) : (
                            <Copy className="h-3.5 w-3.5" aria-hidden />
                          )}
                          {copied === invite.id ? "Copied" : "Copy link"}
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        isLoading={busy === `resend-${invite.id}`}
                        disabled={rowBusy}
                        onClick={() => resend(invite)}
                      >
                        {busy !== `resend-${invite.id}` && <RotateCw className="h-3.5 w-3.5" aria-hidden />}
                        Resend
                      </Button>
                      <Button
                        variant="ghost"
                        className="text-orbit-red hover:bg-orbit-red/10 hover:text-orbit-red"
                        disabled={rowBusy}
                        onClick={() => setConfirming(invite.id)}
                        aria-label={`Withdraw the invite for ${invite.email}`}
                      >
                        <X className="h-3.5 w-3.5" aria-hidden />
                        Withdraw
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
