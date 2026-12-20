"use server";

import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { FieldValue, Timestamp as AdminTimestamp } from "firebase-admin/firestore";
import { resolve4 } from "node:dns/promises";
import { fromPayfast, itnSignatureValid, parseItn, payfastConfirms } from "@/lib/payments/payfast";
import { TIER_DEFINITIONS, paymentCoversTier, type SubscriptionTier } from "@/types/subscription";

/* ------------------------------------------------------------------ */
/*  Payfast ITN (Instant Transaction Notification) Webhook             */
/*                                                                     */
/*  Receives server-to-server POSTs from Payfast when payment events   */
/*  occur. Verifies the MD5 signature, extracts the subscription tier  */
/*  from custom fields, and updates the org's subscription state.      */
/*                                                                     */
/*  Required env vars:                                                 */
/*    PAYFAST_MERCHANT_ID                                              */
/*    PAYFAST_MERCHANT_KEY                                             */
/*    PAYFAST_PASSPHRASE                                               */
/*    PAYFAST_SANDBOX (optional, defaults to "false")                  */
/* ------------------------------------------------------------------ */

export async function POST(req: NextRequest) {
  try {
    // 1. Configured at all? Without Orbit's own merchant account there is
    //    nothing to check a notice against, so nothing is trusted.
    const passphrase = process.env.PAYFAST_PASSPHRASE;
    const expectedMerchantId = process.env.PAYFAST_MERCHANT_ID;
    if (!passphrase || !expectedMerchantId) {
      console.error("[Payfast ITN] PAYFAST_PASSPHRASE or PAYFAST_MERCHANT_ID not configured");
      return NextResponse.json({ error: "Server misconfiguration" }, { status: 500 });
    }

    // 2. The checks PayFast's docs ask for (as /api/pay/payfast does them):
    //    the signature over the fields in the order posted, that it came
    //    from one of PayFast's hosts, our merchant id, and PayFast's VALID.
    const body = await req.text();
    if (!itnSignatureValid(body, passphrase)) {
      console.error("[Payfast ITN] Invalid signature — possible spoofing attempt");
      return NextResponse.json({ error: "Invalid signature" }, { status: 403 });
    }
    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "";
    if (!(await fromPayfast(ip, resolve4))) {
      console.error("[Payfast ITN] Notice from an address that is not PayFast's:", ip);
      return NextResponse.json({ error: "Not from PayFast" }, { status: 403 });
    }
    const { data, signed } = parseItn(body);
    if (data.merchant_id !== expectedMerchantId) {
      console.error("[Payfast ITN] Merchant ID mismatch:", { received: data.merchant_id });
      return NextResponse.json({ error: "Merchant ID mismatch" }, { status: 403 });
    }
    if (!(await payfastConfirms(signed, process.env.PAYFAST_SANDBOX === "true"))) {
      console.error("[Payfast ITN] PayFast did not confirm the notice");
      return NextResponse.json({ error: "Not confirmed" }, { status: 400 });
    }

    console.log("[Payfast ITN] Received notification:", {
      payment_status: data.payment_status,
      m_payment_id: data.m_payment_id,
      custom_str1: data.custom_str1,
      custom_str2: data.custom_str2,
    });

    // 4. Extract custom fields
    //    custom_str1 = orgId
    //    custom_str2 = tier ("foundational", "studio_core" or "business"; Enterprise is never sold here)
    const orgId = data.custom_str1;
    const tier = data.custom_str2;
    const paymentStatus = data.payment_status;
    const payfastSubscriptionId = data.token || data.m_payment_id;

    if (!orgId) {
      console.error("[Payfast ITN] Missing orgId in custom_str1");
      return NextResponse.json({ error: "Missing org reference" }, { status: 400 });
    }

    // 5. Verify org exists
    const orgRef = adminDb.collection("organizations").doc(orgId);
    const orgSnap = await orgRef.get();
    if (!orgSnap.exists) {
      console.error("[Payfast ITN] Organization not found:", orgId);
      return NextResponse.json({ error: "Organization not found" }, { status: 404 });
    }

    // 6. Process based on payment status
    const now = AdminTimestamp.now();

    if (paymentStatus === "COMPLETE") {
      // The checkout form is built in the browser, so the tier and amount
      // in this notice are whatever the buyer submitted. The signature only
      // proves Payfast sent it. Activate a tier only when it is sold
      // self-serve and the full price was actually paid; anything else
      // leaves the org as it was. Payfast still gets its 200. A renewal
      // on the plan the org already has may pay the price it signed up at.
      const tierDef = Object.prototype.hasOwnProperty.call(TIER_DEFINITIONS, tier)
        ? TIER_DEFINITIONS[tier as SubscriptionTier]
        : null;
      const amountPaid = Number(data.amount_gross);
      const currentTier = orgSnap.data()?.subscription?.tier as string | undefined;
      if (!tierDef || !paymentCoversTier(tierDef, amountPaid, currentTier)) {
        console.error("[Payfast ITN] Payment does not match a self-serve tier:", {
          orgId,
          tier,
          amountGross: data.amount_gross,
        });
        return new NextResponse("OK", { status: 200 });
      }
      const activeTier = tierDef.id;

      // custom_str1 comes from the buyer's browser. Paying for a workspace
      // on Free or a trial only gives it a plan, but a workspace already
      // paying under another subscription must not have that one swapped
      // for a stranger's, which the stranger could then cancel.
      const current = orgSnap.data()?.subscription ?? {};
      if (
        current.status === "active" &&
        current.payfastSubscriptionId &&
        payfastSubscriptionId &&
        current.payfastSubscriptionId !== payfastSubscriptionId
      ) {
        console.error("[Payfast ITN] Workspace already pays under another subscription:", { orgId });
        return new NextResponse("OK", { status: 200 });
      }

      await orgRef.update({
        "subscription.tier": activeTier,
        "subscription.status": "active",
        "subscription.billing": tierDef.annualPriceZAR > 0 && amountPaid >= tierDef.annualPriceZAR ? "yearly" : "monthly",
        "subscription.trialEndsAt": FieldValue.delete(),
        "subscription.payfastSubscriptionId": payfastSubscriptionId || null,
        "subscription.currentPeriodStart": now,
        "subscription.updatedAt": now,
      });

      console.log("[Payfast ITN] Subscription activated:", { orgId, tier: activeTier });

      // Log activity
      try {
        const orgData = orgSnap.data();
        const ownerId = orgData?.ownerId;
        let actorName = "System";
        if (ownerId) {
          const ownerSnap = await adminDb.collection("users").doc(ownerId).get();
          actorName = ownerSnap.data()?.name || "System";
        }

        const { logActivity } = await import("@/lib/telemetry");
        await logActivity({
          eventType: "SUBSCRIPTION_UPDATED" as any,
          orgId,
          projectId: null,
          actor: { uid: ownerId || "system", name: actorName },
          metadata: {
            tier: activeTier,
            paymentStatus,
            payfastSubscriptionId,
          },
        });
      } catch (telemetryErr) {
        console.error("[Payfast ITN] Telemetry logging failed:", telemetryErr);
      }
    } else if (paymentStatus === "CANCELLED") {
      // Only the subscription the workspace actually pays under can end
      // its plan: a cancel for any other token leaves it as it is.
      const storedId = orgSnap.data()?.subscription?.payfastSubscriptionId;
      if (!storedId || !payfastSubscriptionId || storedId !== payfastSubscriptionId) {
        console.error("[Payfast ITN] Cancel for a subscription this workspace does not pay under:", { orgId });
        return new NextResponse("OK", { status: 200 });
      }
      await orgRef.update({
        "subscription.tier": "exploration",
        "subscription.status": "cancelled",
        "subscription.updatedAt": now,
      });

      console.log("[Payfast ITN] Subscription cancelled, downgraded to exploration:", orgId);
    } else {
      // Other statuses: log but take no action
      console.log("[Payfast ITN] Unhandled payment status:", paymentStatus, "for org:", orgId);
    }

    // 7. Return 200 OK (required by Payfast)
    return new NextResponse("OK", { status: 200 });
  } catch (error) {
    console.error("[Payfast ITN] Webhook processing error:", error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
