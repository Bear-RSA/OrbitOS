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
   * The Payfast webhook refuses any payment below this, so raising it
   * would also stop renewals from customers still on the old price.
   * Grandfathering a price rise means accepting the old amount there too.
   */
  priceZAR: number;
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
  status: "active" | "cancelled" | "past_due";
  payfastSubscriptionId?: string;
  currentPeriodStart?: Timestamp;
  currentPeriodEnd?: Timestamp;
  updatedAt: Timestamp;
}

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
    description: "For solo operators trying OrbitOS.",
    limits: { maxOwners: 1, maxMembers: 2, maxProjects: 3, maxLiveStreams: 1, maxTaskRemindersPerDay: 10, maxMonthlyReportRecipients: 0, maxGuestsPerEngagement: 0, maxCallParticipants: 2, maxCallGuests: 0, maxVaultStorageMb: 100, maxVaultDocuments: 25, maxTranscriptsPerMonth: 0, maxRecapsPerMonth: 0, maxRecordingMinutesPerMonth: 0, maxChatImagesPerMonth: 100, maxDepartments: 0, maxManagers: 0, maxExecutives: 0, maxInternalManagement: 1, maxApiTokens: 0 },
    priceZAR: 0,
    contactSales: false,
  },
  foundational: {
    id: "foundational",
    name: "Standard",
    description: "For small teams building structure.",
    limits: { maxOwners: 1, maxMembers: 5, maxProjects: 5, maxLiveStreams: 2, maxTaskRemindersPerDay: 30, maxMonthlyReportRecipients: 1, maxGuestsPerEngagement: 3, maxCallParticipants: 4, maxCallGuests: 0, maxVaultStorageMb: 1024, maxVaultDocuments: 200, maxTranscriptsPerMonth: 20, maxRecapsPerMonth: 20, maxRecordingMinutesPerMonth: 120, maxChatImagesPerMonth: 1000, maxDepartments: 0, maxManagers: -1, maxExecutives: 0, maxInternalManagement: 1, maxApiTokens: 2 },
    priceZAR: 299,
    contactSales: false,
  },
  studio_core: {
    id: "studio_core",
    name: "Pro",
    description: "For studios running client delivery.",
    limits: { maxOwners: 3, maxMembers: 15, maxProjects: 25, maxLiveStreams: 4, maxTaskRemindersPerDay: 75, maxMonthlyReportRecipients: 3, maxGuestsPerEngagement: 10, maxCallParticipants: 10, maxCallGuests: 5, maxVaultStorageMb: 5120, maxVaultDocuments: 1000, maxTranscriptsPerMonth: 100, maxRecapsPerMonth: 100, maxRecordingMinutesPerMonth: 600, maxChatImagesPerMonth: 3000, maxDepartments: 10, maxManagers: -1, maxExecutives: 3, maxInternalManagement: 2, maxApiTokens: 5 },
    priceZAR: 699,
    contactSales: false,
  },
  total_visibility: {
    id: "total_visibility",
    name: "Custom",
    description: "For studios of 16 or more, priced with our team.",
    // -1 here means "set by the agreement, up to the hard ceilings", not
    // unlimited: every ceiling in lib/*/ceiling still applies on top.
    limits: { maxOwners: 5, maxMembers: -1, maxProjects: -1, maxLiveStreams: -1, maxTaskRemindersPerDay: -1, maxMonthlyReportRecipients: -1, maxGuestsPerEngagement: -1, maxCallParticipants: -1, maxCallGuests: -1, maxVaultStorageMb: -1, maxVaultDocuments: -1, maxTranscriptsPerMonth: -1, maxRecapsPerMonth: -1, maxRecordingMinutesPerMonth: -1, maxChatImagesPerMonth: -1, maxDepartments: -1, maxManagers: -1, maxExecutives: -1, maxInternalManagement: 3, maxApiTokens: -1 },
    priceZAR: 0,
    contactSales: true,
  },
};

/**
 * Default subscription state for newly created organizations.
 */
export const DEFAULT_SUBSCRIPTION_TIER: SubscriptionTier = "exploration";
