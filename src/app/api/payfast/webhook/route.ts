import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { FieldValue, Timestamp as AdminTimestamp } from "firebase-admin/firestore";
import { resolve4 } from "node:dns/promises";
import { cancelPayfastSubscription, fromPayfast, itnSignatureValid, parseItn, payfastConfirms } from "@/lib/payments/payfast";
import { TIER_DEFINITIONS, paidThrough, paymentCoversTier, type SubscriptionTier } from "@/types/subscription";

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

      // custom_str1 comes from the buyer's browser, so it proves nothing
      // about who is paying. A payment changes this workspace's plan only
      // when it renews the subscription the workspace already pays under,
      // on the same plan, or carries a checkout reference (custom_str3)
      // that this workspace's own billing admin made for this plan
      // (startPlanCheckoutAction). Otherwise a stranger could pay to make
      // their subscription the workspace's, then cancel it.
      const current = orgSnap.data()?.subscription ?? {};

      // A subscription this workspace replaced, whose cancel PayFast didn't
      // confirm, keeps billing under its old reference. Its payments must
      // never move the workspace back to the old plan (and cancel the new
      // one), so they change nothing until it is cancelled by hand.
      const pending: unknown[] = Array.isArray(current.payfastCancelPending) ? current.payfastCancelPending : [];
      if (payfastSubscriptionId && pending.includes(payfastSubscriptionId)) {
        console.error("[Payfast ITN] Payment under a replaced subscription that is still to be cancelled; cancel it in PayFast:", { orgId, token: payfastSubscriptionId });
        return new NextResponse("OK", { status: 200 });
      }

      const renewal =
        Boolean(current.payfastSubscriptionId) &&
        current.payfastSubscriptionId === payfastSubscriptionId &&
        current.tier === activeTier;

      // Each checkout reference belongs to the one subscription its first
      // payment created (the token is stored on it, below). Recurring
      // payments carry the reference they started with, so a payment whose
      // token differs from the stored one is another subscription reusing
      // the reference, and changes nothing.
      const checkoutRef = data.custom_str3 ?? "";
      const checkoutDoc = /^[A-Za-z0-9]{10,40}$/.test(checkoutRef)
        ? adminDb.collection("payfastCheckouts").doc(checkoutRef)
        : null;
      let checkout: FirebaseFirestore.DocumentData | undefined;
      if (renewal) {
        checkout = checkoutDoc ? (await checkoutDoc.get()).data() : undefined;
        if (checkout?.token && checkout.token !== payfastSubscriptionId) {
          console.error("[Payfast ITN] Checkout reference belongs to another subscription:", { orgId });
          return new NextResponse("OK", { status: 200 });
        }
        // A reference made before tokens were stored is bound on renewal.
        if (checkoutDoc && checkout && !checkout.token && checkout.orgId === orgId && payfastSubscriptionId) {
          await checkoutDoc.update({ token: payfastSubscriptionId, boundAt: now });
        }
      } else {
        // The first payment for a reference binds its token, in a
        // transaction so two notices can't both claim it. A retried
        // notice for the same token still applies.
        const verdict = checkoutDoc
          ? await adminDb.runTransaction(async (tx) => {
              const snap = await tx.get(checkoutDoc);
              const c = snap.data();
              if (!c || c.orgId !== orgId || c.tier !== activeTier) return { ok: false as const, why: "foreign" };
              if (c.token && c.token !== payfastSubscriptionId) return { ok: false as const, why: "bound" };
              if (!c.token) tx.update(checkoutDoc, { token: payfastSubscriptionId, boundAt: now });
              return { ok: true as const, checkout: c };
            })
          : { ok: false as const, why: "foreign" };
        if (!verdict.ok) {
          console.error(
            verdict.why === "bound"
              ? "[Payfast ITN] Checkout reference belongs to another subscription:"
              : "[Payfast ITN] Payment without this workspace's checkout reference:",
            { orgId, tier: activeTier }
          );
          return new NextResponse("OK", { status: 200 });
        }
        checkout = verdict.checkout;
      }

      // Paid through the next billing date plus a grace; with no renewal
      // by then the plan counts as Free (tierInForce). Yearly or monthly as
      // the checkout was made, or by the amount for a renewal without one.
      const yearly = checkout
        ? checkout.yearly === true
        : tierDef.annualPriceZAR > 0 && amountPaid >= tierDef.annualPriceZAR;

      await orgRef.update({
        "subscription.tier": activeTier,
        "subscription.status": "active",
        "subscription.billing": yearly ? "yearly" : "monthly",
        "subscription.trialEndsAt": FieldValue.delete(),
        "subscription.payfastSubscriptionId": payfastSubscriptionId || null,
        "subscription.currentPeriodStart": now,
        "subscription.currentPeriodEnd": AdminTimestamp.fromMillis(paidThrough(now.toMillis(), yearly)),
        "subscription.updatedAt": now,
      });

      console.log("[Payfast ITN] Subscription activated:", { orgId, tier: activeTier });

      // A plan change is a new PayFast subscription: stop the old one, or
      // the customer pays for both. Its own CANCELLED notice then arrives
      // for a token that is no longer stored, and is ignored. If PayFast
      // doesn't confirm, the token is kept on the org to be cancelled by
      // hand, and the log says so.
      const previous = typeof current.payfastSubscriptionId === "string" ? current.payfastSubscriptionId : "";
      if (!renewal && previous && previous !== payfastSubscriptionId) {
        const stopped = await cancelPayfastSubscription(previous, {
          merchantId: expectedMerchantId,
          merchantKey: "",
          passphrase,
          sandbox: process.env.PAYFAST_SANDBOX === "true",
        });
        if (!stopped) {
          console.error("[Payfast ITN] Could not cancel the replaced subscription; cancel it in PayFast:", { orgId, token: previous });
          await orgRef.update({ "subscription.payfastCancelPending": FieldValue.arrayUnion(previous) });
        }
      }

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
