import { describe, expect, it } from "vitest";
import { isPublicPath } from "@/lib/auth/public-routes";
import { rand } from "./invoice";
import { cleanPortalMessage, newPortalToken, portalAcceptOps, portalKey, PORTAL_TOKEN, portalView } from "./portal";
import { portalPage } from "./portal-page";

const company = { name: "MiraiStack", email: "info@example.co.za", bank: "FNB", holder: "MiraiStack", account: "123", branch: "250655", payLink: "https://pay.example.com/i/{number}?amt={amount}" };
const lead = { id: "L1", name: "Bloom Florist", dm: "Thandi Mokoena (owner)", owner: "Sam", stage: "Proposal sent", project: "P1" };
const line = (price: number, monthly = false) => ({ name: "Item", detail: "", qty: 1, price, monthly });

const invoices = [
  { id: "i1", lead: "L1", number: "INV-0001", kind: "deposit", pct: 50, issued: "2026-11-01", due: "2026-11-08", status: "Paid", paidAt: "2026-11-05T10:00:00Z", lines: [line(10000)], client: {} },
  { id: "i2", lead: "L1", number: "INV-0002", kind: "balance", pct: 50, issued: "2026-12-01", due: "2026-12-10", status: "Sent", lines: [line(10000)], client: {} },
  { id: "i3", lead: "L1", number: "INV-0003", kind: "full", pct: 50, issued: "2026-12-15", due: "2026-12-30", status: "Sent", repeat: "monthly", lines: [line(450, true)], client: {} },
  { id: "i4", lead: "L1", number: "INV-0004", kind: "full", issued: "2026-12-16", due: "2026-12-30", status: "Draft", lines: [line(999)], client: {} },
  { id: "i5", lead: "L1", number: "INV-0005", kind: "full", issued: "2026-12-16", due: "2026-12-30", status: "Void", lines: [line(999)], client: {} },
  { id: "i6", lead: "L2", number: "INV-0006", kind: "full", issued: "2026-12-16", due: "2026-12-30", status: "Sent", lines: [line(999)], client: {} },
];
const proposals = [
  { id: "p1", lead: "L1", status: "Sent", sentAt: "2026-12-10T09:00:00Z", valid: 14, once: 12000, monthly: 450, lines: [{ n: "Growth website", amt: 12000 }, { n: "Hosting", amt: 450, mo: true }] },
  { id: "p2", lead: "L1", status: "Sent", sentAt: "2026-10-01T09:00:00Z", valid: 14, once: 9000, monthly: 0, lines: [] },
  { id: "p3", lead: "L1", status: "Draft", once: 1, monthly: 0, lines: [] },
  { id: "p4", lead: "L2", status: "Sent", sentAt: "2026-12-10T09:00:00Z", once: 1, monthly: 0, lines: [] },
];
const work = { name: "Bloom website", done: 3, total: 8, next: [{ title: "Client review", due: "2026-12-20", doing: true }] };

const view = () => portalView({ lead, proposals, invoices, company, work, today: "2026-12-18" });

describe("portal links", () => {
  it("are long, random, url-safe and looked up by hash only", () => {
    const a = newPortalToken();
    expect(a).toMatch(PORTAL_TOKEN);
    expect(newPortalToken()).not.toBe(a);
    expect(portalKey(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(portalKey(a)).not.toContain(a);
  });

  it("are public in the route gate, by shape only", () => {
    const t = newPortalToken();
    expect(isPublicPath(`/portal/${t}`)).toBe(true);
    expect(isPublicPath(`/portal/${t}/invoice/inv_1`)).toBe(true);
    expect(isPublicPath(`/portal/short`)).toBe(false);
    expect(isPublicPath(`/portal/${t}/other`)).toBe(false);
  });
});

describe("portalView", () => {
  it("shows only the client's sent and paid invoices, with what is owed and how to pay", () => {
    const v = view();
    expect(v.invoices.map((x) => [x.number, x.state, x.amount])).toEqual([
      ["INV-0003", "Due", 450],
      ["INV-0002", "Overdue", 5000],
      ["INV-0001", "Paid", 5000],
    ]);
    expect(v.owed).toBe(5450);
    expect(v.invoices[0].payLink).toBe("https://pay.example.com/i/INV-0003?amt=450.00");
    expect(v.invoices[2].payLink).toBe("");
    expect(v.invoices[2].paidAt).toBe("2026-11-05");
    expect(v.invoices[0].monthly).toBe(true);
    expect(v.bank).toMatchObject({ bank: "FNB", account: "123" });
  });

  it("hides bank details when nothing is owed", () => {
    const v = portalView({ lead, proposals: [], invoices: [invoices[0]], company, work: null, today: "2026-12-18" });
    expect(v.owed).toBe(0);
    expect(v.bank).toBeNull();
    expect(v.work).toBeNull();
  });

  it("shows sent proposals, never drafts, and marks old ones expired", () => {
    const v = view();
    expect(v.proposals.map((p) => [p.id, p.status, p.validUntil])).toEqual([
      ["p1", "Sent", "2026-12-24"],
      ["p2", "Expired", "2026-10-15"],
    ]);
    expect(v.proposals[0].lines).toEqual([
      { name: "Growth website", amount: 12000, monthly: false },
      { name: "Hosting", amount: 450, monthly: true },
    ]);
  });

  it("shows project progress and greets the contact by first name", () => {
    const v = view();
    expect(v.work).toEqual({ name: "Bloom website", done: 3, total: 8, pct: 38, next: [{ title: "Client review", due: "2026-12-20", doing: true }] });
    expect(v.contact).toBe("Thandi");
    expect(v.client).toBe("Bloom Florist");
    expect(v.accepted).toBe(false);
  });
});

describe("what a client can do", () => {
  it("needs a name and a message", () => {
    expect(cleanPortalMessage({ name: "T", message: "Hi" })).toEqual({ error: "Please add your name" });
    expect(cleanPortalMessage({ name: "Thandi", message: " " })).toEqual({ error: "Please write your message" });
    expect(cleanPortalMessage({ name: " Thandi ", message: "Can we change the colours?" })).toEqual({ name: "Thandi", text: "Can we change the colours?" });
  });

  it("accepting moves the lead on, but never backwards", () => {
    const p = view().proposals[0];
    const ops = portalAcceptOps(lead, p, "Thandi Mokoena", "2026-12-18");
    expect(ops[0].set).toMatchObject({ stage: "Quote accepted", resp: "Interested", next: "2026-12-18" });
    expect((ops[0].push?.item as { text?: string } | undefined)?.text).toBe(`Proposal accepted on the client portal by Thandi Mokoena: ${rand(12000)} once-off and ${rand(450)} a month. Send the deposit invoice.`);
    expect(ops[1]).toEqual({ col: "proposals", id: "p1", set: { status: "Accepted", resp: "Accepted", respAt: "2026-12-18" } });
    const later = portalAcceptOps({ ...lead, stage: "Building" }, p, "Thandi", "2026-12-18");
    expect(later[0].set).not.toHaveProperty("stage");
  });
});

describe("portalPage", () => {
  it("escapes everything and puts the nonce on its only script", () => {
    const v = portalView({ lead: { ...lead, name: '<img src=x onerror="alert(1)">' }, proposals, invoices, company, work, today: "2026-12-18" });
    const html = portalPage(v, "T".repeat(43), "abc123");
    expect(html).not.toContain('<img src=x');
    expect(html).toContain("&lt;img src=x");
    expect(html.match(/<script/g)).toHaveLength(1);
    expect(html).toContain('<script nonce="abc123">');
    expect(html).toContain("Accept the proposal");
    expect(html).toContain("Coming soon");
    expect(html).toContain(`/portal/${"T".repeat(43)}/invoice/i2`);
  });
});
