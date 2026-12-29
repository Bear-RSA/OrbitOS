import { describe, expect, it } from "vitest";
import { paidPortalOf } from "./paid-portals";

const tender = (o: Record<string, unknown>) => ({ kind: "tender", name: "Some project", ...o });

describe("paidPortalOf", () => {
  it("finds a bidding site that sells credits", () => {
    expect(paidPortalOf(tender({ name: "Undisclosed UK teacher (PeoplePerHour)", submit: "Send a proposal on PeoplePerHour" }))).toBe("PeoplePerHour");
    expect(paidPortalOf(tender({ name: "Undisclosed client (Freelancer)" }))).toBe("Freelancer");
    expect(paidPortalOf(tender({ source: "https://www.upwork.com/jobs/~01" }))).toBe("Upwork");
  });

  it("finds a tender service whose documents open only after payment", () => {
    expect(paidPortalOf(tender({ submit: "Online through the Tendersure portal" }))).toBe("Tendersure");
    expect(paidPortalOf(tender({ source: "https://www.onlinetenders.co.za/tenders/south-africa?page=7" }))).toBe("onlinetenders.co.za");
  });

  it("leaves free government and agency portals alone", () => {
    expect(paidPortalOf(tender({ source: "https://www.etenders.gov.za/Home/opportunities?id=1", submit: "e-submission" }))).toBeNull();
    expect(paidPortalOf(tender({ submit: "UNDP Quantum supplier portal only" }))).toBeNull();
    expect(paidPortalOf(tender({ submit: "Through the GIZ e-tendering platform (ausschreibungen.giz.de / DTVP)" }))).toBeNull();
    expect(paidPortalOf(tender({ submit: "Email to tenders@dut.ac.za (no hand delivery)" }))).toBeNull();
  });

  it("only ever matches tenders", () => {
    expect(paidPortalOf({ kind: "revamp", name: "Cafe", research: "Listed on peopleperhour" })).toBeNull();
    expect(paidPortalOf(null)).toBeNull();
  });

  it("does not take a domain that merely ends in guru.com", () => {
    expect(paidPortalOf(tender({ research: "Reviews on restaurantguru.com" }))).toBeNull();
    expect(paidPortalOf(tender({ submit: "Bid on guru.com" }))).toBe("Guru");
  });
});
