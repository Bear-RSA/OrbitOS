import { describe, expect, it } from "vitest";

import { cleanCompany, cleanPayLink, invoiceHtml, cleanInvoice, payLinkFor } from "./invoice";
import { cleanReminderPolicy, DEFAULT_REMINDERS, reminderMessage, remindersDue, reminderStep } from "./reminders";

const policy = cleanReminderPolicy(undefined);
const co = { name: "MiraiStack", bank: "FNB", account: "62001234567", branch: "250655", payLink: "https://pay.example.co.za/miraistack?ref={number}&amount={amount}" };
const inv = (o: Record<string, unknown> = {}) => ({
  id: "inv-1",
  number: "INV-0007",
  kind: "full",
  status: "Sent",
  issued: "2026-12-01",
  due: "2026-12-10",
  sentTo: "accounts@bloom.example",
  client: { name: "Bloom Dental", contact: "Thandi Mokoena", email: "hello@bloom.example" },
  lines: [{ name: "Website", qty: 1, price: 10000 }],
  ...o,
});

describe("reminder policy", () => {
  it("defaults to a heads-up two days before, then 3, 7 and 14 days late, sent by hand", () => {
    expect(policy).toEqual(DEFAULT_REMINDERS);
  });

  it("cleans the days and will not send automatically without a sender", () => {
    const p = cleanReminderPolicy({ before: 99, after: [14, "7", 7, 0, 500], auto: true });
    expect(p.before).toBe(2);
    expect(p.after).toEqual([7, 14]);
    expect(p.auto).toBe(false);
    expect(cleanReminderPolicy({ auto: true, from: { uid: "u1", name: "Lu", email: "lu@x.co" } }).auto).toBe(true);
  });
});

describe("which reminder an invoice is due", () => {
  it("sends a heads-up before the due date, once", () => {
    expect(reminderStep(inv(), policy, "2026-12-08")).toMatchObject({ step: "before", days: -2 });
    expect(reminderStep(inv(), policy, "2026-12-07")).toBeNull();
    expect(reminderStep(inv({ reminders: [{ step: "before", t: "2026-12-08T07:00:00Z" }] }), policy, "2026-12-09")).toBeNull();
  });

  it("sends the latest late step reached, not every one missed", () => {
    expect(reminderStep(inv(), policy, "2026-12-13")).toMatchObject({ step: "late-3", nth: 1, last: false });
    expect(reminderStep(inv(), policy, "2026-12-26")).toMatchObject({ step: "late-14", days: 16, nth: 3, last: true });
    expect(reminderStep(inv({ reminders: [{ step: "late-3", t: "2026-12-13" }] }), policy, "2026-12-15")).toBeNull();
  });

  it("leaves drafts, paid and void invoices alone, and never sends twice in a day", () => {
    for (const status of ["Draft", "Paid", "Void"]) expect(reminderStep(inv({ status }), policy, "2026-12-20")).toBeNull();
    expect(reminderStep(inv({ reminders: [{ step: "before", t: "2026-12-20T06:00:00Z" }] }), policy, "2026-12-20")).toBeNull();
    expect(reminderStep(inv({ sentTo: "", client: { name: "No email" } }), policy, "2026-12-20")).toBeNull();
    expect(reminderStep(inv(), { ...policy, on: false }, "2026-12-20")).toBeNull();
  });

  it("lists what is due with the amount owed, most overdue first", () => {
    const due = remindersDue([inv(), inv({ id: "inv-2", number: "INV-0008", due: "2026-12-17" })], policy, co, "2026-12-20");
    expect(due.map((d) => [d.number, d.step, d.amount])).toEqual([
      ["INV-0007", "late-7", 10000],
      ["INV-0008", "late-3", 10000],
    ]);
  });
});

describe("the reminder and the payment link", () => {
  it("is plain and polite, with the bank details and the link filled in", () => {
    const [r] = remindersDue([inv()], policy, co, "2026-12-13");
    const m = reminderMessage(r, inv(), co, "Lu");
    expect(m.subject).toBe("Friendly reminder: invoice INV-0007 was due on 10 December 2026");
    expect(m.text).toContain("Hi Thandi,");
    expect(m.text).toContain("Account number: 62001234567");
    expect(m.text).toContain("Or pay online: https://pay.example.co.za/miraistack?ref=INV-0007&amount=10000.00");
    const last = reminderMessage(remindersDue([inv()], policy, co, "2026-12-30")[0], inv(), co, "Lu");
    expect(last.subject).toMatch(/^Final reminder/);
  });

  it("accepts only https payment links, and prints them on the invoice", () => {
    expect(cleanPayLink("http://pay.example.com")).toBe("");
    expect(cleanPayLink("javascript:alert(1)")).toBe("");
    expect(cleanPayLink(co.payLink)).toBe(co.payLink);
    const company = cleanCompany(co);
    expect(payLinkFor(company, "INV 9", 12.5)).toBe("https://pay.example.co.za/miraistack?ref=INV%209&amount=12.50");
    expect(invoiceHtml(cleanInvoice(inv()), company)).toContain("Or pay online:");
  });
});
