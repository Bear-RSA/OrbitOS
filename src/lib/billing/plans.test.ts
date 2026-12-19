import { describe, expect, it } from "vitest";
import { TIER_DEFINITIONS, formatRand, paymentCoversTier } from "@/types/subscription";
import { HARD_MAX_PARTICIPANTS } from "@/lib/calls/ceiling";
import { HARD_MAX_RECAPS_PER_MONTH } from "@/lib/transcripts/recap-ceiling";
import { HARD_MAX_RECORDING_MINUTES_PER_MONTH } from "@/lib/calls/recording-ceiling";
import { HARD_MAX_DOCUMENTS, HARD_MAX_STORAGE_BYTES, MB } from "@/lib/vault/ceiling";
import { HARD_MAX_TOKENS_PER_USER } from "@/lib/api/ceiling";

const { exploration, foundational, studio_core, business, total_visibility } = TIER_DEFINITIONS;

describe("plans", () => {
  it("are priced as published", () => {
    expect([exploration.priceZAR, foundational.priceZAR, studio_core.priceZAR, business.priceZAR]).toEqual([0, 539, 1439, 3599]);
    expect([foundational.name, studio_core.name, business.name, total_visibility.name]).toEqual(["Starter", "Growth", "Business", "Enterprise"]);
    expect(total_visibility.fromPriceZAR).toBe(7200);
  });

  it("price a year at ten months", () => {
    for (const d of [foundational, studio_core, business]) expect(d.annualPriceZAR).toBe(d.priceZAR * 10);
  });

  it("stay inside the hard ceilings, so no plan promises more than Orbit allows", () => {
    for (const d of Object.values(TIER_DEFINITIONS)) {
      const l = d.limits;
      if (l.maxCallParticipants !== -1) expect(l.maxCallParticipants).toBeLessThanOrEqual(HARD_MAX_PARTICIPANTS);
      if (l.maxRecapsPerMonth !== -1) expect(l.maxRecapsPerMonth).toBeLessThanOrEqual(HARD_MAX_RECAPS_PER_MONTH);
      if (l.maxRecordingMinutesPerMonth !== -1) expect(l.maxRecordingMinutesPerMonth).toBeLessThanOrEqual(HARD_MAX_RECORDING_MINUTES_PER_MONTH);
      if (l.maxVaultDocuments !== -1) expect(l.maxVaultDocuments).toBeLessThanOrEqual(HARD_MAX_DOCUMENTS);
      if (l.maxVaultStorageMb !== -1) expect(l.maxVaultStorageMb * MB).toBeLessThanOrEqual(HARD_MAX_STORAGE_BYTES);
      if (l.maxApiTokens !== -1) expect(l.maxApiTokens).toBeLessThanOrEqual(HARD_MAX_TOKENS_PER_USER);
    }
  });

  it("formats rand with thousands separators", () => {
    expect(formatRand(0)).toBe("R0");
    expect(formatRand(539)).toBe("R539");
    expect(formatRand(1439)).toBe("R1,439");
    expect(formatRand(35990)).toBe("R35,990");
  });
});

describe("paymentCoversTier", () => {
  it("activates a new subscription only at the current price", () => {
    expect(paymentCoversTier(studio_core, 1439, "exploration")).toBe(true);
    expect(paymentCoversTier(studio_core, 699, "exploration")).toBe(false);
    expect(paymentCoversTier(foundational, 299, "studio_core")).toBe(false);
  });

  it("keeps renewing existing subscribers at the price they signed up at", () => {
    expect(paymentCoversTier(foundational, 299, "foundational")).toBe(true);
    expect(paymentCoversTier(studio_core, 699, "studio_core")).toBe(true);
    expect(paymentCoversTier(studio_core, 299, "studio_core")).toBe(false);
  });

  it("never sells Free or Enterprise through a payment", () => {
    expect(paymentCoversTier(exploration, 100, "exploration")).toBe(false);
    expect(paymentCoversTier(total_visibility, 100000, "total_visibility")).toBe(false);
    expect(paymentCoversTier(null, 100000, undefined)).toBe(false);
    expect(paymentCoversTier(business, Number.NaN, "business")).toBe(false);
  });
});
