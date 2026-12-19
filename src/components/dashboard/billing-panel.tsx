"use client";

import Link from "next/link";

import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/auth-context";
import { db } from "@/lib/firebase/client";
import { doc, onSnapshot, collection, query, where, getDocs } from "firebase/firestore";
import { ScrollReveal } from "@/components/ui/scroll-reveal";
import {
  Crown,
  Users,
  FolderOpen,
  ArrowUpRight,
  CheckCircle2,
  Zap,
  Shield,
  Rocket,
  Eye,
  Building2,
} from "lucide-react";
import { cn } from "@/lib/utils/classnames";
import {
  TIER_DEFINITIONS,
  formatRand,
  tierInForce,
  type SubscriptionTier,
  type OrgSubscription,
} from "@/types/subscription";
import { themeColor } from "@/lib/theme/colors";
import { SELF_SERVE_CHECKOUT, CHECKOUT_PAUSED_NOTE } from "@/lib/billing/checkout";
import { getUpgradeRequestAction, requestUpgradeAction } from "@/app/actions/billing";

/* ------------------------------------------------------------------ */
/*  Billing Panel — subscription management, inside Admin Tools        */
/*                                                                     */
/*  Displays current plan, usage meters, and available tiers.          */
/*  Shown only in Admin Tools; the actions re-check on the server.     */
/* ------------------------------------------------------------------ */

const TIER_ICONS: Record<SubscriptionTier, React.ElementType> = {
  exploration: Eye,
  foundational: Shield,
  studio_core: Rocket,
  business: Building2,
  total_visibility: Crown,
};

const TIER_ACCENTS: Record<SubscriptionTier, string> = {
  exploration: themeColor.inkDim,
  foundational: themeColor.violet,
  studio_core: themeColor.teal,
  business: themeColor.blue,
  total_visibility: themeColor.gold,
};

interface UsageData {
  members: number;
  projects: number;
  owners: number;
}

export function BillingPanel() {
  const { user } = useAuth();
  const [subscription, setSubscription] = useState<Partial<OrgSubscription> | null>(null);
  const [usage, setUsage] = useState<UsageData>({ members: 0, projects: 0, owners: 0 });
  const [loading, setLoading] = useState(true);
  const [pendingTier, setPendingTier] = useState<SubscriptionTier | null>(null);
  const [requesting, setRequesting] = useState<SubscriptionTier | null>(null);
  const [requestError, setRequestError] = useState<{ tier: SubscriptionTier; message: string } | null>(null);
  const [yearly, setYearly] = useState(false);

  const orgId = user?.orgId;

  // While checkout is paused, show which plan this workspace already asked for.
  useEffect(() => {
    if (!orgId || SELF_SERVE_CHECKOUT) return;
    getUpgradeRequestAction().then((res) => {
      if (res.success) setPendingTier(res.pendingTier ?? null);
    });
  }, [orgId, subscription?.tier]);

  async function requestUpgrade(tier: SubscriptionTier) {
    setRequesting(tier);
    setRequestError(null);
    const res = await requestUpgradeAction(tier, yearly ? "yearly" : "monthly");
    setRequesting(null);
    if (res.success) {
      setPendingTier(tier);
    } else {
      setRequestError({ tier, message: res.error || "Couldn't send your request. Try again." });
    }
  }

  // Subscribe to org subscription state
  useEffect(() => {
    if (!orgId) return;

    const unsub = onSnapshot(doc(db, "organizations", orgId), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setSubscription(data?.subscription || { tier: "exploration", status: "active" });
      } else {
        setSubscription({ tier: "exploration", status: "active" });
      }
    });

    return () => unsub();
  }, [orgId]);

  // Fetch current usage counts
  useEffect(() => {
    if (!orgId) return;

    async function fetchUsage() {
      try {
        // Count members
        const membersSnap = await getDocs(
          query(collection(db, "users"), where("orgId", "==", orgId))
        );
        const owners = membersSnap.docs.filter(
          (d) => d.data().role?.toUpperCase() === "OWNER"
        ).length;
        // Members exclude owners, matching `validateTierQuota`.
        const members = membersSnap.size - owners;

        // Count active projects
        const projectsSnap = await getDocs(
          query(collection(db, "projects"), where("orgId", "==", orgId))
        );
        const projects = projectsSnap.docs.filter(
          (d) => !d.data().archived
        ).length;

        setUsage({ members, projects, owners });
      } catch (err) {
        console.error("[BillingPanel] Failed to fetch usage:", err);
      } finally {
        setLoading(false);
      }
    }

    fetchUsage();
  }, [orgId]);

  if (!user || !orgId) return null;

  // A trial that has run out shows as Free, as the server treats it.
  const currentTier = tierInForce(subscription);
  const trialEnds =
    subscription?.status === "trialing" && currentTier !== "exploration" && subscription.trialEndsAt
      ? new Date(subscription.trialEndsAt).toLocaleDateString("en-ZA", { day: "numeric", month: "long" })
      : null;
  const tierDef = TIER_DEFINITIONS[currentTier];
  const tierAccent = TIER_ACCENTS[currentTier];
  const TierIcon = TIER_ICONS[currentTier];

  const isSandbox = process.env.NEXT_PUBLIC_PAYFAST_SANDBOX === "true";
  const merchantId = process.env.NEXT_PUBLIC_PAYFAST_MERCHANT_ID || "";
  const merchantKey = process.env.NEXT_PUBLIC_PAYFAST_MERCHANT_KEY || "";
  const payfastBaseUrl = isSandbox
    ? "https://sandbox.payfast.co.za/eng/process"
    : "https://www.payfast.co.za/eng/process";

  function buildPayfastFields(tier: SubscriptionTier): Record<string, string> {
    const def = TIER_DEFINITIONS[tier];
    const annual = yearly && def.annualPriceZAR > 0;
    const price = annual ? def.annualPriceZAR : def.priceZAR;
    const origin = typeof window !== "undefined" ? window.location.origin : "";

    return {
      merchant_id: merchantId,
      merchant_key: merchantKey,
      amount: price.toFixed(2),
      item_name: `OrbitOS ${def.name} Plan`,
      item_description: `${annual ? "Yearly" : "Monthly"} subscription — ${def.name}`,
      custom_str1: orgId!,
      custom_str2: tier,
      subscription_type: "1",
      billing_date: new Date().toISOString().split("T")[0],
      recurring_amount: price.toFixed(2),
      // Payfast frequency: 3 is monthly, 6 is annual.
      frequency: annual ? "6" : "3",
      cycles: "0",
      return_url: `${origin}/admin`,
      cancel_url: `${origin}/admin`,
      notify_url: `${origin}/api/payfast/webhook`,
    };
  }

  return (
    <div className="space-y-20">
      {/* Active Plan Card */}
      <ScrollReveal delay={100}>
        <div className="space-y-8">
          <h3 className="text-[12px] text-ink-dim">
            Active Subscription
          </h3>

          <div
            className="relative overflow-hidden rounded-2xl bg-surface-sunken ring-1 ring-line/[0.04] p-10"
            style={{ borderTop: `1px solid ${tierAccent}20` }}
          >
            {/* Tier glow accent */}
            <div
              className="absolute top-0 left-1/2 -translate-x-1/2 w-40 h-px"
              style={{ background: `linear-gradient(90deg, transparent, ${tierAccent}40, transparent)` }}
            />

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-10">
              {/* Plan identity */}
              <div className="flex items-center gap-6">
                <div
                  className="w-14 h-14 rounded-2xl flex items-center justify-center ring-1"
                  style={{
                    background: `${tierAccent}08`,
                    borderColor: `${tierAccent}20`,
                    border: `1px solid ${tierAccent}20`,
                  }}
                >
                  <TierIcon className="w-6 h-6" style={{ color: tierAccent }} />
                </div>
                <div>
                  <h4 className="text-xl font-light text-ink tracking-tight">{tierDef.name}</h4>
                  <p className="text-[12px] text-ink-dim font-mono mt-1">
                    {tierDef.contactSales ? "ENTERPRISE" : tierDef.priceZAR === 0 ? "FREE" : `${formatRand(tierDef.priceZAR)}/mo`}
                    <span className="text-ink-dim ml-3">•</span>
                    <span
                      className="ml-3 uppercase tracking-widest text-[11px]"
                      style={{ color: subscription?.status === "active" ? themeColor.teal : themeColor.red }}
                    >
                      {trialEnds ? `trial until ${trialEnds}` : subscription?.status || "active"}
                    </span>
                  </p>
                </div>
              </div>

              {/* Usage gauges */}
              <div className="flex flex-wrap gap-10">
                <UsageMeter
                  label="Owners"
                  icon={Crown}
                  current={usage.owners}
                  limit={tierDef.limits.maxOwners}
                  accent={tierAccent}
                  loading={loading}
                />
                <UsageMeter
                  label="Members"
                  icon={Users}
                  current={usage.members}
                  limit={tierDef.limits.maxMembers}
                  accent={tierAccent}
                  loading={loading}
                />
                <UsageMeter
                  label="Projects"
                  icon={FolderOpen}
                  current={usage.projects}
                  limit={tierDef.limits.maxProjects}
                  accent={tierAccent}
                  loading={loading}
                />
              </div>
            </div>
          </div>
        </div>
      </ScrollReveal>

      {/* Tier Grid */}
      <ScrollReveal delay={200}>
        <div className="space-y-8">
          <div className="flex items-center justify-between">
            <h3 className="text-[12px] text-ink-dim">
              Available Plans
            </h3>
            <div className="flex items-center gap-1 rounded-xl bg-surface-sunken p-1 ring-1 ring-line/[0.04]" role="group" aria-label="Billing period">
              {([false, true] as const).map((y) => (
                <button
                  key={String(y)}
                  type="button"
                  aria-pressed={yearly === y}
                  onClick={() => setYearly(y)}
                  className={cn(
                    "h-8 rounded-lg px-3 text-[12px] transition-colors",
                    yearly === y ? "bg-surface-control text-ink" : "text-ink-dim hover:text-ink"
                  )}
                >
                  {y ? "Yearly · 2 months free" : "Monthly"}
                </button>
              ))}
              <Zap className="ml-1 w-3.5 h-3.5 text-orbit-violet opacity-50" aria-hidden />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {Object.values(TIER_DEFINITIONS).map((def) => {
              const isActive = currentTier === def.id && !trialEnds;
              const Icon = TIER_ICONS[def.id];
              const accent = TIER_ACCENTS[def.id];

              return (
                <div
                  key={def.id}
                  className={cn(
                    "group relative rounded-2xl p-8 transition-all duration-300",
                    isActive
                      ? "bg-surface-sunken ring-1"
                      : "bg-surface-sunken ring-1 ring-line/[0.03] hover:ring-line/[0.06] hover:bg-surface-sunken"
                  )}
                  style={isActive ? { borderColor: `${accent}30`, boxShadow: `inset 0 1px 0 ${accent}10, 0 0 0 1px ${accent}20` } : {}}
                >
                  {/* Active indicator */}
                  {isActive && (
                    <div className="absolute top-4 right-4 flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5" style={{ color: accent }} />
                      <span
                        className="text-[12px]"
                        style={{ color: accent }}
                      >
                        Active
                      </span>
                    </div>
                  )}

                  <div className="flex items-start gap-5 mb-8">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center"
                      style={{
                        background: `${accent}08`,
                        border: `1px solid ${accent}15`,
                      }}
                    >
                      <Icon className="w-4 h-4" style={{ color: accent }} />
                    </div>
                    <div>
                      <h4 className="text-[15px] font-light text-ink tracking-tight">
                        {def.name}
                      </h4>
                      <p className="text-[11px] text-ink-dim mt-1 font-light">
                        {def.description}
                      </p>
                    </div>
                  </div>

                  {/* Limits */}
                  <div className="space-y-3 mb-8">
                    <LimitRow label="Owners" value={def.limits.maxOwners} />
                    <LimitRow label="Members" value={def.limits.maxMembers} />
                    <LimitRow label="Projects" value={def.limits.maxProjects} />
                    <LimitRow label="Departments" value={def.limits.maxDepartments} />
                  </div>

                  {/* Price + Action */}
                  <div className="flex items-center justify-between pt-6 border-t border-line/[0.04]">
                    <div>
                      <span className="text-xl font-light text-ink tracking-tight">
                        {def.contactSales ? (def.fromPriceZAR ? `From ${formatRand(def.fromPriceZAR)}` : "Agreed") : def.priceZAR === 0 ? "Free" : formatRand(yearly && def.annualPriceZAR ? def.annualPriceZAR : def.priceZAR)}
                      </span>
                      {!def.contactSales && def.priceZAR > 0 && (
                        <span className="text-[11px] font-mono text-ink-dim ml-1.5">{yearly && def.annualPriceZAR ? "/yr" : "/mo"}</span>
                      )}
                    </div>

                    {isActive ? (
                      <span className="text-[12px] text-ink-dim">
                        Current Plan
                      </span>
                    ) : def.id === "exploration" ? (
                      /* Free tier — route to auth */
                      <Link
                        href="/login"
                        className="flex items-center gap-2 h-9 px-5 rounded-xl text-[12px] transition-all duration-300 bg-surface-control hover:bg-surface-hover text-ink ring-1 ring-line/[0.04] hover:ring-line/[0.08]"
                      >
                        Get Started
                        <ArrowUpRight className="w-3 h-3 opacity-60" />
                      </Link>
                    ) : def.contactSales ? (
                      /* Custom tier — route to contact sales */
                      <Link
                        href="/contact-sales"
                        className="flex items-center gap-2 h-9 px-5 rounded-xl text-[12px] transition-all duration-300 bg-surface-control hover:bg-surface-hover text-ink ring-1 ring-line/[0.04] hover:ring-line/[0.08]"
                      >
                        Contact Sales
                        <ArrowUpRight className="w-3 h-3 opacity-60" />
                      </Link>
                    ) : !SELF_SERVE_CHECKOUT ? (
                      /* Paid tiers while checkout is paused: ask sales */
                      pendingTier === def.id ? (
                        <span className="flex items-center gap-2 text-[12px] text-ink-dim">
                          <CheckCircle2 className="w-3.5 h-3.5" style={{ color: accent }} />
                          Requested
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => requestUpgrade(def.id)}
                          disabled={requesting !== null}
                          className="flex items-center gap-2 h-9 px-5 rounded-xl text-[12px] transition-all duration-300 bg-surface-control hover:bg-surface-hover text-ink ring-1 ring-line/[0.04] hover:ring-line/[0.08] cursor-pointer disabled:opacity-50 disabled:cursor-default"
                        >
                          {requesting === def.id ? "Sending…" : "Request upgrade"}
                          <ArrowUpRight className="w-3 h-3 opacity-60" />
                        </button>
                      )
                    ) : (
                      /* Paid tiers (Starter, Growth, Business) — Payfast POST form */
                      <form method="POST" action={payfastBaseUrl}>
                        {Object.entries(buildPayfastFields(def.id)).map(([key, value]) => (
                          <input key={key} type="hidden" name={key} value={value} />
                        ))}
                        <button
                          type="submit"
                          className="flex items-center gap-2 h-9 px-5 rounded-xl text-[12px] transition-all duration-300 bg-surface-control hover:bg-surface-hover text-ink ring-1 ring-line/[0.04] hover:ring-line/[0.08] cursor-pointer"
                        >
                          Get Started
                          <ArrowUpRight className="w-3 h-3 opacity-60" />
                        </button>
                      </form>
                    )}
                  </div>
                  {requestError?.tier === def.id && (
                    <p role="alert" className="mt-3 text-[11px] text-orbit-red">{requestError.message}</p>
                  )}
                  {pendingTier === def.id && (
                    <p className="mt-3 text-[11px] text-ink-dim">
                      We&apos;ve got your request and will be in touch by email to move you across.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </ScrollReveal>

      {/* Payment notice */}
      <ScrollReveal delay={300}>
        <div className="flex items-center gap-4 px-6 py-4 rounded-xl bg-surface-sunken ring-1 ring-line/[0.03]">
          <Shield className="w-4 h-4 text-ink-faint flex-shrink-0" />
          <p className="text-[11px] font-mono text-ink-dim leading-relaxed">
            {SELF_SERVE_CHECKOUT
              ? "Payments are processed securely via Payfast. All subscriptions are billed monthly in ZAR. Downgrade to Free at any time."
              : CHECKOUT_PAUSED_NOTE}
          </p>
        </div>
      </ScrollReveal>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Sub-components                                                     */
/* ------------------------------------------------------------------ */

function UsageMeter({
  label,
  icon: Icon,
  current,
  limit,
  accent,
  loading,
}: {
  label: string;
  icon: React.ElementType;
  current: number;
  limit: number;
  accent: string;
  loading: boolean;
}) {
  const isUnlimited = limit === -1;
  const percentage = isUnlimited ? 30 : Math.min((current / limit) * 100, 100);
  const isNearLimit = !isUnlimited && percentage >= 80;

  return (
    <div className="min-w-[120px]">
      <div className="flex items-center gap-2 mb-2.5">
        <Icon className="w-3 h-3 text-ink-faint" />
        <span className="text-[12px] text-ink-dim">{label}</span>
      </div>
      <div className="flex items-baseline gap-1.5 mb-3">
        <span className="text-lg font-light text-ink tracking-tight">
          {loading ? "—" : current}
        </span>
        <span className="text-[11px] font-mono text-ink-dim">
          / {isUnlimited ? "∞" : limit}
        </span>
      </div>
      {/* Progress bar */}
      <div className="h-1 w-full rounded-full bg-surface-control overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-700 ease-out"
          style={{
            width: `${percentage}%`,
            background: isNearLimit ? themeColor.red : accent,
            opacity: loading ? 0.3 : 0.7,
          }}
        />
      </div>
    </div>
  );
}

function LimitRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[11px] font-mono text-ink-dim">{label}</span>
      <span className="text-[12px] font-mono text-ink-muted">
        {value === -1 ? "Unlimited" : value === 0 ? "Not included" : value}
      </span>
    </div>
  );
}
