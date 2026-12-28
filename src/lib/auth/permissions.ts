import { adminDb } from "@/lib/firebase/admin";
import { canOpenPage } from "@/lib/access/pages";
import { isWorkspaceRole, type RankLimits } from "@/lib/members/rank";

/**
 * Verifies if a user has access to a project.
 * A user has access if they belong to the same organization as the project.
 */
export async function verifyProjectAccess(userId: string, projectId: string) {
  try {
    // 1. Get project
    const projectDoc = await adminDb.collection("projects").doc(projectId).get();
    if (!projectDoc.exists) {
      return { hasAccess: false, error: "Project not found" };
    }
    const projectData = projectDoc.data();
    const projectOrgId = projectData?.orgId;

    // 2. Get user
    const userDoc = await adminDb.collection("users").doc(userId).get();
    if (!userDoc.exists) {
      return { hasAccess: false, error: "User not found" };
    }
    const userData = userDoc.data();
    const userOrgId = userData?.orgId;

    if (!userData || !isWorkspaceRole(userData.role)) {
      return { hasAccess: false, error: "Access denied. Valid operational role required." };
    }

    if (!canOpenPage(userData, "projects")) {
      return { hasAccess: false, error: "You don't have access to Projects. Ask Internal Management to turn it on." };
    }

    // 3. Compare org IDs
    if (projectOrgId && userOrgId && projectOrgId === userOrgId) {
      return { hasAccess: true, orgId: projectOrgId };
    }

    return { hasAccess: false, error: "Unauthorized access to project" };
  } catch (error) {
    console.error("Error verifying project access:", error);
    return { hasAccess: false, error: "Internal server error" };
  }
}

/**
 * Validates if a user exists and holds the OWNER role in their organization.
 */
export async function validateOwner(userId: string, targetUserId?: string, projectId?: string) {
  try {
    if (!userId) {
      return { isOwner: false, error: "User ID is required" };
    }

    const userDoc = await adminDb.collection("users").doc(userId).get();
    if (!userDoc.exists) {
      return { isOwner: false, error: "User not found" };
    }
    const userData = userDoc.data();
    if (!userData || !userData.orgId) {
      return { isOwner: false, error: "User lacks organization assignment" };
    }
    
    if (userData.role !== "OWNER") {
      return { isOwner: false, error: "Only the workspace owner can do this." };
    }

    const callerOrgId = userData.orgId;

    if (projectId) {
      const projectDoc = await adminDb.collection("projects").doc(projectId).get();
      if (!projectDoc.exists) {
        return { isOwner: false, error: "Project not found" };
      }
      if (projectDoc.data()?.orgId !== callerOrgId) {
        return { isOwner: false, error: "Project does not belong to your workspace" };
      }
    }

    if (targetUserId) {
      const targetDoc = await adminDb.collection("users").doc(targetUserId).get();
      if (!targetDoc.exists) {
        return { isOwner: false, error: "Target user not found" };
      }
      if (targetDoc.data()?.orgId !== callerOrgId) {
        return { isOwner: false, error: "Target user is not a member of your workspace" };
      }
    }
    
    return { isOwner: true, orgId: callerOrgId };
  } catch (error) {
    console.error("Error validating owner status:", error);
    return { isOwner: false, error: "Internal server error during authorization" };
  }
}

/* ------------------------------------------------------------------ */
/*  Tier Quota Validation                                              */
/* ------------------------------------------------------------------ */

import {
  TIER_DEFINITIONS,
  limitsWithAddOns,
  paidPeriodLapsed,
  tierFeatures,
  tierInForce,
} from "@/types/subscription";
import type { DeskFeature, OrgSubscription, SubscriptionTier, QuotaResource, TierLimits } from "@/types/subscription";
import { isDeskOrg } from "@/lib/desk/access-client";

/**
 * Master switch for tier enforcement.
 *
 * Tiers are defined and priced, but nothing is gated yet: features are being
 * built out in full first, and the decision about what lands in which tier
 * comes at the end. Until then every quota check passes.
 *
 * Leaving the call sites wired up while this is off means turning enforcement
 * on is a one-line env change, not a re-integration. Before flipping it,
 * backfill `organizations/{id}.subscription` — orgs without that field fall
 * through to `exploration` (1 owner / 2 members / 3 projects), which would
 * lock existing workspaces out of creating anything.
 */
const GUARDRAILS_ENABLED = process.env.BILLING_GUARDRAILS_ENABLED === "true";

/* ------------------------------------------------------------------ */
/*  Tier resolution                                                     */
/* ------------------------------------------------------------------ */

/**
 * Tier lookups are cached because the live-telemetry check runs on every SSE
 * connect, and paying an org read to decide whether to allow a stream would
 * undercut the point of guarding stream cost in the first place. A tier change
 * takes effect within the TTL, which is fine for a monthly subscription.
 */
const TIER_CACHE_TTL_MS = 60_000;

/**
 * The plan in force for one workspace: its tier (a trial that has run out
 * counts as Free), its limits with add-ons on top, and the desk features
 * the tier opens. `home` is MiraiStack's own workspace, which has the
 * whole desk whatever its plan. `enforced` is GUARDRAILS_ENABLED: while
 * it is off nothing is gated, as before.
 */
export interface OrgPlan {
  tier: SubscriptionTier;
  status: OrgSubscription["status"];
  trialEndsAt: number | null;
  billing: "monthly" | "yearly";
  limits: TierLimits;
  features: DeskFeature[];
  home: boolean;
  enforced: boolean;
}

const planCache = new Map<string, { plan: OrgPlan; expires: number }>();

export async function resolveOrgPlan(orgId: string): Promise<OrgPlan> {
  const now = Date.now();
  const hit = planCache.get(orgId);
  if (hit && hit.expires > now) return hit.plan;

  let sub: Partial<OrgSubscription> | null = null;
  try {
    const orgDoc = await adminDb.collection("organizations").doc(orgId).get();
    sub = orgDoc.exists ? (orgDoc.data()?.subscription as Partial<OrgSubscription>) || null : null;
  } catch (error) {
    console.error("Error resolving organization tier:", error);
    // Fall through to the default rather than failing the caller — the hard
    // cost ceilings still apply on top of whatever this returns.
  }
  const tier = tierInForce(sub, now);
  const plan: OrgPlan = {
    tier,
    // A run-out trial reads as cancelled; a PayFast plan whose paid period ran out, as past due.
    status: sub?.status === "trialing" && tier !== sub.tier ? "cancelled" : paidPeriodLapsed(sub, now) ? "past_due" : sub?.status || "active",
    trialEndsAt: sub?.status === "trialing" && Number.isFinite(Number(sub.trialEndsAt)) ? Number(sub.trialEndsAt) : null,
    billing: sub?.billing === "yearly" ? "yearly" : "monthly",
    limits: limitsWithAddOns(TIER_DEFINITIONS[tier].limits, sub?.addOns),
    features: tierFeatures(tier),
    home: isDeskOrg(orgId),
    enforced: GUARDRAILS_ENABLED,
  };
  planCache.set(orgId, { plan, expires: now + TIER_CACHE_TTL_MS });
  return plan;
}

/** Forget a workspace's cached plan, after its subscription was changed here. */
export function forgetOrgPlan(orgId: string): void {
  planCache.delete(orgId);
}

export async function resolveOrgTier(orgId: string): Promise<SubscriptionTier> {
  return (await resolveOrgPlan(orgId)).tier;
}

async function resolveOrgLimits(orgId: string): Promise<TierLimits> {
  return (await resolveOrgPlan(orgId)).limits;
}

/** Whether the plan opens a desk feature. Everything is open while enforcement is off, and in the home workspace. */
export function planAllows(plan: OrgPlan, feature: DeskFeature): boolean {
  return !plan.enforced || plan.home || plan.features.includes(feature);
}

/** A desk limit for this plan: -1 (not narrowed) while enforcement is off and in the home workspace. */
export function planLimit(plan: OrgPlan, key: "maxPayrollEmployees" | "maxWhatsAppNumbers"): number {
  return !plan.enforced || plan.home ? -1 : plan.limits[key];
}

/**
 * Per-user concurrent live-telemetry allowance for an organization.
 *
 * Returns -1 while enforcement is off, meaning "the tier does not narrow the
 * allowance" — the hard ceiling in `lib/telemetry/stream-guard` still governs.
 * That split is deliberate: cost protection must be live NOW, on Blaze, while
 * the paywall stays dark until tier assignment is finalised.
 */
export async function resolveLiveStreamLimit(orgId: string): Promise<number> {
  if (!GUARDRAILS_ENABLED) return -1;
  if (!orgId) return -1;

  return (await resolveOrgLimits(orgId)).maxLiveStreams;
}

/**
 * Per-organization allowance of due-soon reminder emails for one daily run.
 *
 * Same contract as `resolveLiveStreamLimit`: -1 means "the tier does not
 * narrow the allowance", and the hard ceiling in `lib/tasks/due-reminders`
 * governs regardless. Reminders are a Resend invoice, so the ceiling has to
 * be live now even while the paywall stays dark.
 */
export async function resolveTaskReminderLimit(orgId: string): Promise<number> {
  if (!GUARDRAILS_ENABLED) return -1;
  if (!orgId) return -1;

  return (await resolveOrgLimits(orgId)).maxTaskRemindersPerDay;
}

/**
 * Owners this organization's monthly health report may go to.
 *
 * Same contract as the reminder limit: -1 means "the tier does not narrow
 * it", and the hard ceiling in `lib/reports/monthly-run` governs regardless.
 */
export async function resolveMonthlyReportLimit(orgId: string): Promise<number> {
  if (!GUARDRAILS_ENABLED) return -1;
  if (!orgId) return -1;

  return (await resolveOrgLimits(orgId)).maxMonthlyReportRecipients;
}

/**
 * Off-platform guests one engagement may carry for this organization.
 *
 * Same contract as the two above: -1 means "the tier does not narrow the
 * allowance", and the hard ceiling in `lib/calendar/invite-dispatch`
 * governs regardless. Guest invites are a Resend invoice, so that ceiling
 * is live now even while the paywall stays dark.
 */
export async function resolveGuestInviteLimit(orgId: string): Promise<number> {
  if (!GUARDRAILS_ENABLED) return -1;
  if (!orgId) return -1;

  return (await resolveOrgLimits(orgId)).maxGuestsPerEngagement;
}

/**
 * What this organization's plan allows in a call.
 *
 * Same contract as the three above: -1 on either field means "the tier
 * does not narrow it", and the ceilings in `lib/calls/ceiling` govern
 * regardless. A call is billed in participant-minutes, so those ceilings
 * are live now even while the paywall stays dark.
 *
 * Returned as a pair because the two are always needed together — every
 * join path has to know both how many people may be in the room and
 * whether this one is allowed to be an outsider.
 */
export async function resolveCallLimits(
  orgId: string
): Promise<{ maxParticipants: number; maxGuests: number }> {
  if (!GUARDRAILS_ENABLED || !orgId) {
    return { maxParticipants: -1, maxGuests: -1 };
  }

  const limits = await resolveOrgLimits(orgId);

  return {
    maxParticipants: limits.maxCallParticipants,
    maxGuests: limits.maxCallGuests,
  };
}

/**
 * What this organization's plan allows the Vault to hold.
 *
 * Same contract as the resolvers above: -1 on either field means "the
 * tier does not narrow it", and the ceilings in `lib/vault/ceiling`
 * govern regardless. Stored bytes are a Cloudinary invoice that keeps
 * arriving every month, so those ceilings are live now even while the
 * paywall stays dark.
 *
 * Returned as a pair because admitting an upload needs both: a workspace
 * can be inside its byte allowance and out of document slots, or the
 * reverse, and checking one without the other lets an upload through on
 * a limit it already passed.
 */
export async function resolveVaultLimits(
  orgId: string
): Promise<{ maxStorageMb: number; maxDocuments: number }> {
  if (!GUARDRAILS_ENABLED || !orgId) {
    return { maxStorageMb: -1, maxDocuments: -1 };
  }

  const limits = await resolveOrgLimits(orgId);

  return {
    maxStorageMb: limits.maxVaultStorageMb,
    maxDocuments: limits.maxVaultDocuments,
  };
}

/**
 * Calls this organization's plan may transcribe in a month.
 *
 * Same contract as the resolvers above: -1 means "the tier does not
 * narrow it", and the ceiling in `lib/transcripts/ceiling` governs
 * regardless.
 *
 * Unlike the others there is no vendor invoice behind this one — capture
 * runs in each participant's browser. What it protects is Firestore write
 * volume, which is a Blaze line item all the same, so the ceiling is live
 * now even while the paywall stays dark.
 */
export async function resolveTranscriptLimit(orgId: string): Promise<number> {
  if (!GUARDRAILS_ENABLED) return -1;
  if (!orgId) return -1;

  return (await resolveOrgLimits(orgId)).maxTranscriptsPerMonth;
}

/**
 * AI meeting recaps this organization's plan may generate in a month.
 *
 * Same contract as `resolveTranscriptLimit`: -1 means "the tier does not
 * narrow it", and the ceiling in `lib/transcripts/recap-ceiling` governs
 * regardless of the guardrails flag.
 */
export async function resolveRecapLimit(orgId: string): Promise<number> {
  if (!GUARDRAILS_ENABLED) return -1;
  if (!orgId) return -1;

  return (await resolveOrgLimits(orgId)).maxRecapsPerMonth;
}

/**
 * Cloud recording minutes this organization's plan allows in a month.
 * Same contract as `resolveRecapLimit`; the ceiling in
 * `lib/calls/recording-ceiling` governs regardless of the flag.
 */
export async function resolveRecordingLimit(orgId: string): Promise<number> {
  if (!GUARDRAILS_ENABLED) return -1;
  if (!orgId) return -1;

  return (await resolveOrgLimits(orgId)).maxRecordingMinutesPerMonth;
}

/**
 * Video person-minutes this organization's plan includes a month, add-ons
 * counted. -1 when the tier does not narrow it (enforcement off, or
 * MiraiStack's own workspace); the hard ceiling in `lib/calls/video-usage`
 * governs regardless, because every minute is billed by Daily.
 */
export async function resolveVideoLimit(orgId: string): Promise<number> {
  if (!GUARDRAILS_ENABLED) return -1;
  if (!orgId || isDeskOrg(orgId)) return -1;

  return (await resolveOrgLimits(orgId)).maxVideoMinutesPerMonth;
}

/**
 * Pictures this organization's plan may paste or attach into chat in a
 * month.
 *
 * Same contract as the resolvers above: -1 means "the tier does not
 * narrow it", and the ceiling in `lib/messages/image-ceiling` governs
 * regardless. A pasted screenshot is a Cloudinary upload that bills
 * every month it is kept, so the ceiling is live now even while the
 * paywall stays dark.
 */
export async function resolveChatImageLimit(orgId: string): Promise<number> {
  if (!GUARDRAILS_ENABLED) return -1;
  if (!orgId) return -1;

  return (await resolveOrgLimits(orgId)).maxChatImagesPerMonth;
}

/**
 * Departments this organization's plan may hold.
 *
 * Same contract as the resolvers above: -1 means "the tier does not
 * narrow it", and the ceiling in `lib/members/hierarchy` governs
 * regardless. 0 is the paid-plan gate.
 */
export async function resolveDepartmentLimit(orgId: string): Promise<number> {
  if (!GUARDRAILS_ENABLED) return -1;
  if (!orgId) return -1;

  return (await resolveOrgLimits(orgId)).maxDepartments;
}

/**
 * Which ranks this organization's plan unlocks. Same contract as the
 * resolvers above: -1 means "the tier does not narrow it", 0 is the gate.
 */
export async function resolveRankLimits(orgId: string): Promise<RankLimits> {
  if (!GUARDRAILS_ENABLED || !orgId) return { maxManagers: -1, maxExecutives: -1, maxTeamLeads: -1 };

  const { maxManagers, maxExecutives, maxDepartments } = await resolveOrgLimits(orgId);
  return { maxManagers, maxExecutives, maxTeamLeads: maxDepartments === 0 ? 0 : -1 };
}

/**
 * Personal access tokens one person may hold. Same contract as the
 * resolvers above: -1 means "the tier does not narrow it", and the
 * ceiling in `lib/api/ceiling` governs regardless. 0 is the paid-plan gate.
 */
export async function resolveApiTokenLimit(orgId: string): Promise<number> {
  if (!GUARDRAILS_ENABLED) return -1;
  if (!orgId) return -1;

  return (await resolveOrgLimits(orgId)).maxApiTokens;
}

/** Whether tier limits are enforced yet. For display only; checks use the resolvers. */
export function billingGuardrailsEnabled(): boolean {
  return GUARDRAILS_ENABLED;
}

/**
 * Validates whether an organization's current resource usage allows
 * one more of the requested resource type under its active subscription tier.
 *
 * Usage: call before creating projects, inviting members, or promoting owners.
 */
export async function validateTierQuota(
  orgId: string,
  resource: QuotaResource
): Promise<{ allowed: boolean; error?: string; current?: number; limit?: number }> {
  // Pre-enforcement phase — see GUARDRAILS_ENABLED above.
  if (!GUARDRAILS_ENABLED) {
    return { allowed: true };
  }

  try {
    if (!orgId) {
      return { allowed: false, error: "Organization ID is required." };
    }

    // 1. Fetch org subscription state
    const tier = await resolveOrgTier(orgId);
    const limits = await resolveOrgLimits(orgId);

    // 2. Resolve the applicable limit
    let maxAllowed: number;
    switch (resource) {
      case "members":
        maxAllowed = limits.maxMembers;
        break;
      case "projects":
        maxAllowed = limits.maxProjects;
        break;
      case "owners":
        maxAllowed = limits.maxOwners;
        break;
      default:
        return { allowed: false, error: "Unknown resource type." };
    }

    // Unlimited tier — skip counting
    if (maxAllowed === -1) {
      return { allowed: true };
    }

    // 3. Count current usage from Firestore
    let currentCount = 0;

    if (resource === "members") {
      // Members only. Owners have their own allowance (`maxOwners`), and
      // the plans are sold as "1 owner + 2 members", so counting the owner
      // here would quietly take a seat off every tier.
      const usersSnap = await adminDb
        .collection("users")
        .where("orgId", "==", orgId)
        .get();
      currentCount = usersSnap.docs.filter(
        (doc) => doc.data().role !== "OWNER"
      ).length;
    } else if (resource === "projects") {
      // Count active (non-archived) projects in the org
      const projectsSnap = await adminDb
        .collection("projects")
        .where("orgId", "==", orgId)
        .get();
      // Filter out archived projects in-memory (Firestore lacks != on missing fields)
      currentCount = projectsSnap.docs.filter(
        (doc) => !doc.data().archived
      ).length;
    } else if (resource === "owners") {
      const ownersSnap = await adminDb
        .collection("users")
        .where("orgId", "==", orgId)
        .where("role", "==", "OWNER")
        .get();
      currentCount = ownersSnap.size;
    }

    // 4. Evaluate
    if (currentCount >= maxAllowed) {
      const tierName = TIER_DEFINITIONS[tier].name;
      return {
        allowed: false,
        error: `${tierName} plan limit reached: ${currentCount}/${maxAllowed} ${resource}. Upgrade your subscription to add more.`,
        current: currentCount,
        limit: maxAllowed,
      };
    }

    return { allowed: true, current: currentCount, limit: maxAllowed };
  } catch (error) {
    console.error("Error validating tier quota:", error);
    return { allowed: false, error: "Internal server error during quota validation." };
  }
}
