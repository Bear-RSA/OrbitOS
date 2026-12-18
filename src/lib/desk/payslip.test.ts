import { describe, expect, it } from "vitest";
import { cleanCompany } from "./invoice";
import { cleanPayslip, payslipHtml, payslipProblems, payslipTotals, UIF_CEILING } from "./payslip";
import { cleanReceipt, receiptHtml, receiptProblems } from "./receipt";

const slip = (o: Record<string, unknown> = {}) =>
  cleanPayslip({ number: "PS-0001", period: "2026-12", payDate: "2026-12-25", employee: { name: "Thandi", account: "123456789" }, gross: 20000, paye: 2500, ...o });

describe("payslips", () => {
  it("takes 1% UIF from each side, capped at the ceiling", () => {
    const t = payslipTotals(slip());
    expect(t.uifEmployee).toBe(Math.round(UIF_CEILING) / 100);
    expect(t.uifEmployer).toBe(t.uifEmployee);
    expect(t.net).toBe(20000 - 2500 - t.uifEmployee);
    expect(t.cost).toBe(20000 + t.uifEmployer);
  });

  it("charges UIF on pay below the ceiling, and adds allowances before it", () => {
    const t = payslipTotals(slip({ gross: 8000, paye: 0, additions: [{ name: "Travel", amount: 1000 }], deductions: [{ name: "Medical aid", amount: 500 }] }));
    expect(t.earnings).toBe(9000);
    expect(t.uifEmployee).toBe(90);
    expect(t.net).toBe(9000 - 90 - 500);
  });

  it("leaves UIF off when it is switched off", () => {
    const t = payslipTotals(slip({ uif: false }));
    expect(t.uifEmployee).toBe(0);
    expect(t.net).toBe(17500);
  });

  it("drops empty lines and bad values", () => {
    const p = slip({ gross: -5, paye: 0, period: "December", additions: [{ name: "", amount: 50 }, { name: "Bonus", amount: "abc" }] });
    expect(p.gross).toBe(0);
    expect(p.period).toBe("");
    expect(p.additions).toEqual([]);
    expect(payslipProblems(p)).toEqual(["Add the monthly salary", "Pick the month this pays for"]);
  });

  it("escapes what it prints and shows only the account's last four digits", () => {
    const html = payslipHtml(slip({ employee: { name: "<b>X</b>", account: "123456789" } }), cleanCompany({}));
    expect(html).toContain("&lt;b&gt;X&lt;/b&gt;");
    expect(html).not.toContain("123456789");
    expect(html).toContain("6789");
  });
});

describe("receipts", () => {
  it("cleans and checks a receipt", () => {
    const r = cleanReceipt({ number: "RCT-0001", date: "2026-12-18", client: { name: "Acme" }, amount: "1500.456", method: "Bitcoin" });
    expect(r.amount).toBe(1500.46);
    expect(r.method).toBe("EFT");
    expect(receiptProblems(r)).toEqual([]);
    expect(receiptProblems(cleanReceipt({}))).toHaveLength(4);
  });

  it("escapes the payer", () => {
    const html = receiptHtml(cleanReceipt({ number: "R1", date: "2026-12-18", client: { name: "<script>" }, amount: 10 }), cleanCompany({}));
    expect(html).not.toContain("<script>");
    expect(html).toMatch(/R10[.,]00/);
  });
});
