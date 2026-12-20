"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { Clock } from "lucide-react";

import { useAuth } from "@/contexts/auth-context";
import { db } from "@/lib/firebase/client";
import { isDeskOrg } from "@/lib/desk/access-client";
import { freeLimitsLine, trialState, type TrialState } from "@/lib/billing/trial";
import type { OrgSubscription } from "@/types/subscription";

/* ------------------------------------------------------------------ */
/*  Trial banner                                                        */
/*                                                                     */
/*  The owner sees how long the free trial has left from 5 days before */
/*  it ends, and what changed for 30 days after. Nothing renders while */
/*  the trial has plenty of time, or once a plan is paid.              */
/* ------------------------------------------------------------------ */

export function TrialBanner() {
  const { user } = useAuth();
  const orgId = user?.orgId;
  const isOwner = user?.role === "OWNER";
  const [trial, setTrial] = useState<TrialState | null>(null);

  useEffect(() => {
    if (!orgId || !isOwner || isDeskOrg(orgId)) return;
    const unsub = onSnapshot(
      doc(db, "organizations", orgId),
      (snap) => setTrial(trialState(snap.data()?.subscription as Partial<OrgSubscription> | undefined)),
      () => setTrial(null)
    );
    return () => unsub();
  }, [orgId, isOwner]);

  if (!trial || (trial.phase !== "ending" && trial.phase !== "ended")) return null;

  const ended = trial.phase === "ended";
  const when = trial.daysLeft === 1 ? "tomorrow" : `in ${trial.daysLeft} days`;

  return (
    <div
      role="status"
      className="mb-8 rounded-xl border border-orbit-amber/25 bg-surface-sunken p-4 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <Clock className="mt-0.5 h-4 w-4 flex-shrink-0 text-orbit-amber" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-ink-strong">
            {ended ? `Your ${trial.planName} trial has ended` : `Your ${trial.planName} trial ends ${when}`}
          </p>
          <p className="mt-1 text-sm text-ink-muted">
            {ended
              ? `Your workspace is on Free now: ${freeLimitsLine()}. Your data is all still here. Choose a plan to switch everything back on.`
              : `After that your workspace moves to Free: ${freeLimitsLine()}. Choose a plan to keep everything as it is.`}
          </p>
          <div className="mt-3 flex flex-wrap gap-4 text-sm">
            <Link href="/admin" className="font-medium text-ink-strong underline underline-offset-4 hover:text-ink">
              Choose a plan
            </Link>
            <Link href="/pricing" className="text-ink-muted underline underline-offset-4 hover:text-ink">
              Compare plans
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
