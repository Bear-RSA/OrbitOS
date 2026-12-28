/* ------------------------------------------------------------------ */
/*  Subscription Tier Schema                                           */
/*  Defines operational tiers, resource limits, and Firestore shape.   */
/* ------------------------------------------------------------------ */

import { Timestamp } from "firebase/firestore";

/**
 * The four subscription tiers available in OrbitOS.
 */
export type SubscriptionTier =
  | "exploration"
  | "foundational"
  | "studio_core"
  | "business"
  | "total_visibility";

/**
 * Resource limits enforced per tier.
 * A value of -1 indicates unlimited.
 */
export interface TierLimits {
  maxOwners: number;
  maxMembers: number;
  maxProjects: number;
  /**
   * Concurrent live telemetry streams one user may hold open.
   *
   * Unlike the other limits this one is metered because it COSTS: each open
   * stream is a Firestore listener, and each connect buys a fresh window of
   * document reads. It is the first limit here that maps to a Blaze line item
   * rather than to a seat, which is exactly why it belongs on the tier.
   *
   * The runtime hard ceiling in `lib/telemetry/stream-guard` applies on top
   * and is never widened by this value — -1 means "the tier does not narrow
   * it", not "unlimited".
   */
  maxLiveStreams: number;
  /**
   * Due-soon reminder emails one organization may have sent on its behalf
   * per daily run.
   *
   * Metered for the same reason as `maxLiveStreams`: every reminder is a
   * Resend send, so a workspace with a thousand tasks landing on one day is
   * a line item rather than a seat. -1 means "the tier does not narrow it".
   *
   * The hard ceiling in `lib/tasks/due-reminders` applies on top and is
   * never widened by this value.
   */
  maxTaskRemindersPerDay: number;

  /**
   * Owners who receive the monthly health report.
   *
   * Metered because each copy is a Resend send. 0 is the paid-plan gate:
   * the report is a studio's record of how its month went, and a free
   * workspace already sees the live version on its dashboard.
   *
   * The hard ceiling in `lib/reports/monthly-run` applies on top and is
   * never widened by this value: -1 means "the tier does not narrow it".
   */
  maxMonthlyReportRecipients: number;

  /**
   * Off-platform guests invitable to a single engagement.
   *
   * Metered for the same reason as the two above: every guest is a Resend
   * send on create, another on any reschedule, and another on cancel. It
   * is also the tier's natural shape — inviting outside clients into the
   * workspace is what a studio pays for, not something a free account
   * needs at volume.
   *
   * The hard ceiling in `lib/calendar/invite-dispatch` applies on top and
   * is never widened by this value: -1 means "the tier does not narrow
   * it", not "unlimited".
   */
  maxGuestsPerEngagement: number;

  /**
   * People in one call, direct or scheduled.
   *
   * Metered because a call bills in participant-minutes — the first limit
   * here that costs more the longer it is used rather than more the more
   * often it is used. 2 is a working free tier: one operative can call
   * another, which is the thing a solo studio actually needs.
   *
   * The hard ceiling in `lib/calls/ceiling` applies on top and is never
   * widened by this value.
   */
  maxCallParticipants: number;

  /**
   * People from outside the workspace who may enter a call — invited
   * guests and walk-ins alike.
   *
   * 0 means the paid-plan gate, the same idiom `maxGuestsPerEngagement`
   * already uses. Letting an outside client into a room is the shape of
   * the tier: it is what a studio pays for, and it is also the path that
   * puts unauthenticated strangers on the invoice.
   */
  maxCallGuests: number;

  /**
   * Megabytes of company records one organization may keep in the Vault.
   *
   * Metered because stored bytes are the one cost here that keeps
   * arriving: a call ends and an email is sent once, but a scanned
   * archive bills every month until somebody deletes it. It is also
   * where the tier's shape is honest — a solo operator needs somewhere
   * to put a registration certificate, and a studio holding a decade of
   * payroll is buying a filing cabinet.
   *
   * The hard ceiling in `lib/vault/ceiling` applies on top and is never
   * widened by this value: -1 means "the tier does not narrow it".
   */
  maxVaultStorageMb: number;

  /**
   * Documents one organization may keep in the Vault.
   *
   * Paired with the byte allowance because the two guard different
   * failures — bytes guard the storage bill, the count guards every
   * open of the shelf, which subscribes to the whole collection.
   */
  maxVaultDocuments: number;

  /**
   * Calls one organization may transcribe in a calendar month.
   *
   * The odd one out among these, because there is no vendor behind it:
   * capture runs in each participant's own browser and costs nothing per
   * minute. What it meters is Firestore — every utterance in every call
   * is a document write, and a recognizer left running in a forgotten
   * room writes until somebody notices.
   *
   * 0 is the paid-plan gate, the same idiom `maxCallGuests` and
   * `maxGuestsPerEngagement` already use. A written record of what was
   * decided in a meeting is a studio's thing to want, not a solo
   * operator's, and it is also the feature most able to run up a bill
   * quietly.
   *
   * The hard ceiling in `lib/transcripts/ceiling` applies on top and is
   * never widened by this value: -1 means "the tier does not narrow it".
   */
  maxTranscriptsPerMonth: number;

  /**
   * AI meeting recaps one organization may generate in a calendar month.
   *
   * Each recap is one Claude API call over a finished transcript, billed
   * by the token. Generated once per meeting and shared by everyone who
   * was in it, so this counts meetings, not readers. The hard ceiling in
   * `lib/transcripts/recap-ceiling` applies on top: -1 means "the tier
   * does not narrow it".
   */
  maxRecapsPerMonth: number;

  /**
   * Minutes of cloud recording one organization may make in a calendar
   * month. Daily bills each recorded minute (about $0.0135, plus storage),
   * whoever is in the room. The hard ceiling in
   * `lib/calls/recording-ceiling` applies on top: -1 means "the tier
   * does not narrow it".
   */
  maxRecordingMinutesPerMonth: number;

  /**
   * Video person-minutes one organization may use in a calendar month:
   * every minute each person (member or guest) spends in a call. Daily
   * bills exactly this (about $0.004 a person-minute), so it is metered
   * from Daily's own session records (lib/calls/video-usage) and joining
   * is refused once it is spent. The hard ceiling there applies on top:
   * -1 means "the tier does not narrow it".
   */
  maxVideoMinutesPerMonth: number;

  /**
   * Pictures one organization may paste or attach into chat in a
   * calendar month.
   *
   * A screenshot in a thread is a Cloudinary upload, and unlike a GIF
   * from the catalogue the bytes are ours: stored every month after
   * the message scrolls away, and served every time somebody opens
   * the thread. Counted per picture rather than per byte because the
   * per-file ceiling in `lib/messages/image-ceiling` already bounds
   * what one picture can weigh, so pictures × ceiling is the bill.
   *
   * Not a paid-plan gate: showing a colleague what you are looking at
   * is basic chat, and a free workspace that cannot paste a screenshot
   * reads as broken rather than as a tier. The free allowance is small
   * because the storage is forever.
   *
   * The hard ceiling in `lib/messages/image-ceiling` applies on top and
   * is never widened by this value: -1 means "the tier does not narrow
   * it".
   */
  maxChatImagesPerMonth: number;

  /**
   * Departments one organization may arrange its people into.
   *
   * Not a cost: a department is one small document. It is on the tier
   * because structure is what a growing studio pays for, so 0 is the
   * paid-plan gate, the same idiom `maxCallGuests` uses.
   *
   * The hard ceiling in `lib/members/hierarchy` applies on top and is
   * never widened by this value: -1 means "the tier does not narrow it".
   */
  maxDepartments: number;

  /**
   * Managers one organization may name. 0 is the plan gate (Free has
   * none); there is no count above that on any plan, because every
   * Manager already takes a member seat.
   *
   * Not a cost. Ranks are what a growing team upgrades for, so plans
   * unlock them rather than meter them. See `lib/members/rank`.
   */
  maxManagers: number;

  /**
   * Executives one organization may name. Counted, unlike every other
   * rank, because an Executive carries Owner powers: unlimited
   * Executives on Pro would make `maxOwners` meaningless. -1 means "set
   * by the agreement" on Custom.
   */
  maxExecutives: number;

  /**
   * People in Internal Management, who hold the key to Admin Tools. See
   * `lib/internal-management/rules`.
   *
   * Never above 3 on any plan. FOR FUTURE BEAR: a Custom client can buy
   * more, priced at whatever the rate is when the deal is made. Sell it by
   * setting `seatOverride` on `internal_management/{orgId}`; nothing here
   * changes.
   */
  maxInternalManagement: number;

  /**
   * Personal access tokens one person may hold, for connecting their own
   * AI assistant or scripts to the API under `/api/v1`.
   *
   * 0 is the paid-plan gate. Every API request is Firestore reads and a
   * throttle write, and an agent left looping is the shape that runs up
   * a bill without anyone watching, so this sits with the other
   * cost-bearing limits.
   *
   * The hard ceilings in `lib/api/ceiling` apply on top and are never
   * widened by this value: -1 means "the tier does not narrow it".
   */
  maxApiTokens: number;

  /**
   * Employees one organization may keep on payroll (desk Salaries). Not a
   * vendor cost: payroll is what a growing business pays for, so 0 is the
   * paid-plan gate. -1 means "the tier does not narrow it".
   */
  maxPayrollEmployees: number;

  /**
   * WhatsApp Business numbers one organization may connect to the shared
   * inbox. Meta bills each business for its own messages, so this is not
   * a cost to Orbit; 0 is the plan gate. -1 means "the tier does not
   * narrow it".
   */
  maxWhatsAppNumbers: number;
}

/**
 * Full tier definition including display metadata and pricing.
 */
export interface TierDefinition {
  id: SubscriptionTier;
  name: string;
  description: string;
  limits: TierLimits;
  /**
   * Monthly price in ZAR (0 = free, or priced per agreement when
   * `contactSales` is set).
   *
   * The Payfast webhook refuses any payment below this for a new
   * subscription. A renewal from a workspace already on the plan may pay
   * one of `legacyPricesZAR` instead: that is how a price rise is
   * grandfathered (see `paymentCoversTier`).
   */
  priceZAR: number;
  /**
   * The yearly price in ZAR: ten months for twelve. 0 when there is no
   * yearly price (Free, and plans priced by agreement).
   */
  annualPriceZAR: number;
  /**
   * For a plan priced by agreement, the lowest monthly price to show
   * ("from R…"). 0 when not shown.
   */
  fromPriceZAR: number;
  /**
   * Earlier monthly prices still accepted when a workspace already on
   * this plan renews. The December 2026 rise kept R299 and R699 for
   * existing subscribers.
   */
  legacyPricesZAR?: number[];
  /**
   * Sold through a sales conversation rather than self-serve checkout.
   * Never activated by a Payfast payment: the tier is set on the
   * organization by hand once the agreement is signed.
   */
  contactSales: boolean;
}

/**
 * Firestore document shape stored at `organizations/{orgId}.subscription`.
 */
export interface OrgSubscription {
  tier: SubscriptionTier;
  /** "trialing": on `tier` until `trialEndsAt`, then Free unless paid. */
  status: "active" | "cancelled" | "past_due" | "trialing";
  /** When a trial ends, in milliseconds. Only read while status is "trialing". */
  trialEndsAt?: number;
  /** How the plan is paid. Yearly is ten months' price for twelve. */
  billing?: "monthly" | "yearly";
  /** Extras bought on top of the plan, set by sales (scripts/set-plan.js). */
  addOns?: PlanAddOns;
  payfastSubscriptionId?: string;
  /** PayFast tokens replaced by a plan change that PayFast didn't confirm cancelling. Their payments are ignored. */
  payfastCancelPending?: string[];
  currentPeriodStart?: Timestamp;
  /**
   * Set only by PayFast payments: the next billing date plus
   * PAYMENT_GRACE_DAYS. Once it passes with no renewal the plan counts as
   * Free (paidPeriodLapsed). Plans set by sales leave it unset.
   */
  currentPeriodEnd?: Timestamp;
  updatedAt: Timestamp;
}

/**
 * Extras on top of a plan. Each adds to one limit; none can lift a limit
 * past the hard ceilings in lib/*\/ceiling.
 */
export interface PlanAddOns {
  /** Extra members (seats). */
  users?: number;
  payrollEmployees?: number;
  /** Extra AI recaps a month (sold in 50s). */
  recaps?: number;
  /** Extra recording minutes a month (sold in 300s). */
  recordingMinutes?: number;
  /** Extra vault storage in GB (sold in 10s). */
  vaultGb?: number;
  /** Extra WhatsApp numbers (also how Starter gets the inbox). */
  whatsappNumbers?: number;
  /** Extra video person-minutes a month (sold in 5,000s). */
  videoMinutes?: number;
}

/** Days a new workspace spends on Growth before it falls back to Free. */
export const TRIAL_DAYS = 14;
export const TRIAL_TIER: SubscriptionTier = "studio_core";

/**
 * Days a plan paid through PayFast stays on after its billing date. PayFast
 * retries a failed charge for a few days, and a renewal notice can arrive
 * late, so a workspace is not dropped to Free the morning the card is due.
 */
export const PAYMENT_GRACE_DAYS = 7;

/**
 * When a PayFast payment made at `fromMs` stops covering the plan: the next
 * billing date (a month or a year on, the day clamped to the month's end,
 * so 31 January is paid through 28 February) plus the grace days.
 */
export function paidThrough(fromMs: number, yearly: boolean): number {
  const d = new Date(fromMs);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + (yearly ? 12 : 1));
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d.getTime() + PAYMENT_GRACE_DAYS * 86_400_000;
}

/** Milliseconds from a Firestore Timestamp (client or admin), a number or a Date; NaN otherwise. */
function millisOf(value: unknown): number {
  if (typeof value === "number") return value;
  if (value instanceof Date) return value.getTime();
  if (value && typeof value === "object") {
    const v = value as { toMillis?: () => number; seconds?: number; _seconds?: number };
    if (typeof v.toMillis === "function") return v.toMillis();
    if (typeof v.seconds === "number") return v.seconds * 1000;
    if (typeof v._seconds === "number") return v._seconds * 1000;
  }
  return NaN;
}

/**
 * A plan paid through PayFast whose paid period, grace included, has run
 * out: the renewal never came. Plans set by sales have no PayFast
 * subscription and no paid period, so they never lapse here.
 */
export function paidPeriodLapsed(sub: Partial<OrgSubscription> | null | undefined, now = Date.now()): boolean {
  if (!sub?.payfastSubscriptionId || sub.currentPeriodEnd == null) return false;
  const ends = millisOf(sub.currentPeriodEnd);
  return Number.isFinite(ends) && ends <= now;
}

/**
 * The plan in force: a trial that has run out, or a PayFast plan whose
 * paid period has run out, counts as Free. Pure, so the resolver, the
 * billing panel and the tests all agree.
 */
export function tierInForce(sub: Partial<OrgSubscription> | null | undefined, now = Date.now()): SubscriptionTier {
  const tier = sub?.tier && Object.prototype.hasOwnProperty.call(TIER_DEFINITIONS, sub.tier) ? sub.tier : DEFAULT_SUBSCRIPTION_TIER;
  if (sub?.status === "trialing") {
    const ends = Number(sub.trialEndsAt);
    if (!Number.isFinite(ends) || ends <= now) return DEFAULT_SUBSCRIPTION_TIER;
  }
  if (paidPeriodLapsed(sub, now)) return DEFAULT_SUBSCRIPTION_TIER;
  return tier;
}

const count = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : 0);
const plus = (limit: number, extra: number) => (limit === -1 ? -1 : limit + extra);

/** A plan's limits with its add-ons on top. -1 stays -1 (set by agreement). */
export function limitsWithAddOns(limits: TierLimits, addOns: PlanAddOns | null | undefined): TierLimits {
  const a = addOns || {};
  return {
    ...limits,
    maxMembers: plus(limits.maxMembers, count(a.users)),
    maxPayrollEmployees: plus(limits.maxPayrollEmployees, count(a.payrollEmployees)),
    maxRecapsPerMonth: plus(limits.maxRecapsPerMonth, count(a.recaps)),
    maxRecordingMinutesPerMonth: plus(limits.maxRecordingMinutesPerMonth, count(a.recordingMinutes)),
    maxVideoMinutesPerMonth: plus(limits.maxVideoMinutesPerMonth, count(a.videoMinutes)),
    maxVaultStorageMb: plus(limits.maxVaultStorageMb, count(a.vaultGb) * 1024),
    maxWhatsAppNumbers: plus(limits.maxWhatsAppNumbers, count(a.whatsappNumbers)),
  };
}

/**
 * The desk's paid features, by plan. Free has the sales pipeline and
 * invoices paid by bank transfer; Starter adds the rest of the books;
 * Growth adds salary payouts. Payroll and WhatsApp follow their limits
 * (maxPayrollEmployees, maxWhatsAppNumbers), so an add-on can open them.
 */
export type DeskFeature = "accounting" | "onlinePay" | "reminders" | "portal" | "payouts";

const FEATURES: Record<SubscriptionTier, DeskFeature[]> = {
  exploration: [],
  foundational: ["accounting", "onlinePay", "reminders", "portal"],
  studio_core: ["accounting", "onlinePay", "reminders", "portal", "payouts"],
  business: ["accounting", "onlinePay", "reminders", "portal", "payouts"],
  total_visibility: ["accounting", "onlinePay", "reminders", "portal", "payouts"],
};

export const tierFeatures = (tier: SubscriptionTier): DeskFeature[] => FEATURES[tier] || [];

/**
 * Quota resource types that can be validated against tier limits.
 */
export type QuotaResource = "members" | "projects" | "owners";

/* ------------------------------------------------------------------ */
/*  Tier Definitions (Source of Truth)                                  */
/* ------------------------------------------------------------------ */

export const TIER_DEFINITIONS: Record<SubscriptionTier, TierDefinition> = {
  exploration: {
    id: "exploration",
    name: "Free",
    description: "For one or two people trying OrbitOS.",
    limits: { maxOwners: 1, maxMembers: 2, maxProjects: 3, maxLiveStreams: 1, maxTaskRemindersPerDay: 10, maxMonthlyReportRecipients: 0, maxGuestsPerEngagement: 0, maxCallParticipants: 2, maxCallGuests: 0, maxVaultStorageMb: 100, maxVaultDocuments: 25, maxTranscriptsPerMonth: 0, maxRecapsPerMonth: 0, maxRecordingMinutesPerMonth: 0, maxVideoMinutesPerMonth: 500, maxChatImagesPerMonth: 100, maxDepartments: 0, maxManagers: 0, maxExecutives: 0, maxInternalManagement: 1, maxApiTokens: 0, maxPayrollEmployees: 0, maxWhatsAppNumbers: 0 },
    priceZAR: 0,
    annualPriceZAR: 0,
    fromPriceZAR: 0,
    contactSales: false,
  },
  foundational: {
    id: "foundational",
    name: "Starter",
    description: "For small teams invoicing, paying and getting paid.",
    limits: { maxOwners: 1, maxMembers: 5, maxProjects: 10, maxLiveStreams: 2, maxTaskRemindersPerDay: 30, maxMonthlyReportRecipients: 1, maxGuestsPerEngagement: 3, maxCallParticipants: 4, maxCallGuests: 2, maxVaultStorageMb: 1024, maxVaultDocuments: 200, maxTranscriptsPerMonth: 20, maxRecapsPerMonth: 20, maxRecordingMinutesPerMonth: 120, maxVideoMinutesPerMonth: 2000, maxChatImagesPerMonth: 1000, maxDepartments: 0, maxManagers: -1, maxExecutives: 0, maxInternalManagement: 1, maxApiTokens: 2, maxPayrollEmployees: 5, maxWhatsAppNumbers: 0 },
    priceZAR: 539,
    annualPriceZAR: 5390,
    fromPriceZAR: 0,
    legacyPricesZAR: [299],
    contactSales: false,
  },
  studio_core: {
    id: "studio_core",
    name: "Growth",
    description: "For growing teams running sales, payroll and delivery.",
    limits: { maxOwners: 3, maxMembers: 15, maxProjects: 50, maxLiveStreams: 4, maxTaskRemindersPerDay: 75, maxMonthlyReportRecipients: 3, maxGuestsPerEngagement: 10, maxCallParticipants: 10, maxCallGuests: 5, maxVaultStorageMb: 5120, maxVaultDocuments: 1000, maxTranscriptsPerMonth: 100, maxRecapsPerMonth: 100, maxRecordingMinutesPerMonth: 600, maxVideoMinutesPerMonth: 5000, maxChatImagesPerMonth: 3000, maxDepartments: 10, maxManagers: -1, maxExecutives: 3, maxInternalManagement: 2, maxApiTokens: 5, maxPayrollEmployees: 15, maxWhatsAppNumbers: 1 },
    priceZAR: 1439,
    annualPriceZAR: 14390,
    fromPriceZAR: 0,
    legacyPricesZAR: [699],
    contactSales: false,
  },
  business: {
    id: "business",
    name: "Business",
    description: "For established companies of up to 45 people.",
    limits: { maxOwners: 5, maxMembers: 40, maxProjects: -1, maxLiveStreams: 6, maxTaskRemindersPerDay: 150, maxMonthlyReportRecipients: 5, maxGuestsPerEngagement: 20, maxCallParticipants: 12, maxCallGuests: 10, maxVaultStorageMb: 20480, maxVaultDocuments: 2000, maxTranscriptsPerMonth: 300, maxRecapsPerMonth: 300, maxRecordingMinutesPerMonth: 1000, maxVideoMinutesPerMonth: 15000, maxChatImagesPerMonth: 3000, maxDepartments: 50, maxManagers: -1, maxExecutives: 5, maxInternalManagement: 2, maxApiTokens: 10, maxPayrollEmployees: 50, maxWhatsAppNumbers: 3 },
    priceZAR: 3599,
    annualPriceZAR: 35990,
    fromPriceZAR: 0,
    contactSales: false,
  },
  total_visibility: {
    id: "total_visibility",
    name: "Enterprise",
    description: "For larger companies, with limits and price set by agreement.",
    // -1 here means "set by the agreement, up to the hard ceilings", not
    // unlimited: every ceiling in lib/*/ceiling still applies on top.
    limits: { maxOwners: 5, maxMembers: -1, maxProjects: -1, maxLiveStreams: -1, maxTaskRemindersPerDay: -1, maxMonthlyReportRecipients: -1, maxGuestsPerEngagement: -1, maxCallParticipants: -1, maxCallGuests: -1, maxVaultStorageMb: -1, maxVaultDocuments: -1, maxTranscriptsPerMonth: -1, maxRecapsPerMonth: -1, maxRecordingMinutesPerMonth: -1, maxVideoMinutesPerMonth: -1, maxChatImagesPerMonth: -1, maxDepartments: -1, maxManagers: -1, maxExecutives: -1, maxInternalManagement: 3, maxApiTokens: -1, maxPayrollEmployees: -1, maxWhatsAppNumbers: -1 },
    priceZAR: 0,
    annualPriceZAR: 0,
    fromPriceZAR: 7200,
    contactSales: true,
  },
};

/** "R1,439": a whole-rand price as the pricing page and billing show it. */
export function formatRand(amount: number): string {
  return "R" + Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * Whether a Payfast payment pays for a self-serve plan. A new
 * subscription must pay the current price. A renewal from a workspace
 * already on the plan may pay an earlier price it signed up at, so a
 * price rise never stops an existing subscriber's renewals.
 */
export function paymentCoversTier(
  def: TierDefinition | null,
  amountPaid: number,
  currentTier: string | undefined,
): boolean {
  if (!def || def.contactSales || def.priceZAR <= 0) return false;
  if (!Number.isFinite(amountPaid)) return false;
  if (amountPaid >= def.priceZAR) return true;
  if (currentTier !== def.id) return false;
  return (def.legacyPricesZAR || []).some((p) => p > 0 && amountPaid >= p);
}

/**
 * Default subscription state for newly created organizations.
 */
export const DEFAULT_SUBSCRIPTION_TIER: SubscriptionTier = "exploration";
