import { describe, expect, it } from "vitest";

import { cashReport, paidReport, payrollReport, salesReport, type DeskBooks } from "./reports";

const TODAY = "2026-12-18";
const books = (o: Partial<DeskBooks> = {}): DeskBooks => ({ leads: [], proposals: [], invoices: [], money: [], payslips: [], settings: [], ...o });
const inv = (o: Record<string, unknown>) => ({ id: String(o.number), kind: "full", lines: [{ name: "Work", qty: 1, price: Number(o.price ?? 1000) }], ...o, client: { name: o.client ?? "Client" } });

describe("cash forecast", () => {
  const b = books({
    settings: [{ id: "finance", balance: 10000, asOf: "2026-12-15" }],
    money: [
      { id: "rent", type: "out", title: "Rent", amount: 8000, date: "2026-12-01", repeat: "monthly" },
      { id: "in", type: "in", title: "Old payment", amount: 500, date: "2026-12-16", repeat: "none" },
      { id: "plan", type: "out", title: "Maybe", amount: 99999, date: "2026-12-20", repeat: "none", planned: true },
    ],
    invoices: [
      inv({ number: "A", status: "Sent", due: "2026-12-24", price: 4000 }),
      inv({ number: "B", status: "Sent", due: "2026-12-01", price: 3000 }),
      inv({ number: "C", status: "Draft", due: "2026-12-24", price: 7000 }),
    ],
  });
  const cash = cashReport(b, TODAY);

  it("moves the last balance on to today, and leaves planned-only entries out", () => {
    expect(cash.opening).toBe(10500);
    expect(cash.weeks).toHaveLength(13);
    expect(cash.daily).toHaveLength(92);
    expect(cash.daily[0]).toEqual({ d: TODAY, balance: 10500, moneyIn: 0, moneyOut: 0 });
  });

  it("counts invoices sent and not yet due, but shows overdue ones apart", () => {
    expect(cash.weeks[0]).toMatchObject({ start: "2026-12-19", end: "2026-12-25", fromInvoices: 4000, moneyIn: 4000, moneyOut: 0, closing: 14500 });
    expect(cash.overdue).toEqual({ amount: 3000, count: 1 });
    expect(cash.horizons[0]).toMatchObject({ days: 30, moneyIn: 4000, moneyOut: 8000, closing: 6500 });
  });

  it("finds the lowest point", () => {
    const tight = cashReport(books({ settings: [{ id: "finance", balance: 5000, asOf: TODAY }], money: [{ id: "r", type: "out", amount: 8000, date: "2026-12-20", repeat: "none" }] }), TODAY);
    expect(tight.lowest).toEqual({ date: "2026-12-20", balance: -3000 });
  });
});

describe("sales by rep", () => {
  const b = books({
    leads: [
      { id: "1", owner: "Lu", stage: "Live", price: 10000, host: 450, contactedAt: "2026-11-01", wonAt: "2026-11-21" },
      { id: "2", owner: "Lu", stage: "Lost / opted out", price: 8000, contactedAt: "2026-11-02" },
      { id: "3", owner: "Lu", stage: "Quote accepted", price: 5000 },
      { id: "4", owner: "Sam", stage: "Replied", price: 20000, contactedAt: "2026-12-01" },
      { id: "5", stage: "Not contacted" },
      { id: "6", owner: "Lu", kind: "tender", stage: "Won", price: 99999 },
    ],
    proposals: [{ id: "p", lead: "3", status: "Sent", sentAt: "2026-12-10" }],
  });
  const s = salesReport(b, TODAY);

  it("gives each rep a win rate over closed deals and a weighted pipeline", () => {
    const lu = s.reps.find((r) => r.owner === "Lu")!;
    expect(lu).toMatchObject({ leads: 3, won: 1, lost: 1, open: 1, winRate: 0.5, pipeline: 5000, weighted: 4000, wonValue: 10000, wonMonthly: 450, avgDaysToWin: 20 });
    expect(s.reps.find((r) => r.owner === "Sam")).toMatchObject({ winRate: null, weighted: 3000 });
    expect(s.reps.map((r) => r.owner)).toContain("Unassigned");
  });

  it("leaves tenders out and counts the funnel", () => {
    expect(s.total.leads).toBe(5);
    expect(s.funnel).toEqual([
      { step: "Leads", count: 5 },
      { step: "Contacted", count: 4 },
      { step: "Replied", count: 3 },
      { step: "Proposal sent", count: 2 },
      { step: "Won", count: 1 },
    ]);
    expect(s.wonRecent).toEqual({ days: 90, count: 1, value: 10000 });
  });
});

describe("getting paid", () => {
  const b = books({
    invoices: [
      inv({ number: "1", client: "Bloom", status: "Paid", issued: "2026-11-01", due: "2026-11-08", paidAt: "2026-11-05" }),
      inv({ number: "2", client: "Slow Co", status: "Paid", issued: "2026-10-01", due: "2026-10-08", paidAt: "2026-11-10" }),
      inv({ number: "3", status: "Sent", due: "2026-12-25", price: 2000 }),
      inv({ number: "4", status: "Sent", due: "2026-10-01", price: 500 }),
      inv({ number: "5", status: "Sent", due: "2026-12-10", price: 700, repeat: "monthly" }),
    ],
  });
  const p = paidReport(b, TODAY);

  it("works out days to pay and the share paid on time", () => {
    expect(p).toMatchObject({ avgDays: 22, medianDays: 22, onTime: 0.5, paidCount: 2, outstanding: 3200, monthlyRecurring: 700 });
    expect(p.slowest[0]).toEqual({ client: "Slow Co", avgDays: 40, count: 1 });
  });

  it("ages what is owed", () => {
    expect(p.aged.map((a) => a.amount)).toEqual([2000, 700, 0, 500, 0]);
  });
});

describe("payroll against money in", () => {
  it("uses payslips where they were made, and the calendar elsewhere", () => {
    const b = books({
      money: [
        { id: "s", type: "out", category: "Salaries and wages", amount: 20000, date: "2026-07-25", repeat: "monthly" },
        { id: "i", type: "in", category: "Website project", amount: 50000, date: "2026-07-01", repeat: "monthly" },
        { id: "r", type: "out", category: "Rent", amount: 5000, date: "2026-07-01", repeat: "monthly" },
      ],
      payslips: [{ id: "p", period: "2026-11", gross: 30000 }],
    });
    const months = payrollReport(b, TODAY);
    expect(months.map((m) => m.month)).toEqual(["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
    expect(months[0]).toMatchObject({ moneyIn: 50000, payroll: 20000, fromPayslips: false, otherCosts: 5000, share: 0.4 });
    expect(months[4]).toMatchObject({ payroll: 30177.12, fromPayslips: true });
    // December so far: the 25th's salary has not happened yet.
    expect(months[5]).toMatchObject({ payroll: 0, moneyIn: 50000 });
  });
});
