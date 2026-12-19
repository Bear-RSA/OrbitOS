import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  accountTypeOf,
  createPayout,
  payoutProblems,
  payoutState,
  payoutStatus,
  statementReference,
  STITCH_API_URL,
  STITCH_BANKS,
  STITCH_TOKEN_URL,
  stitchBankId,
  StitchError,
  stitchToken,
  type PayoutRequest,
} from "./stitch";
import { payBlock, payoutRecord, salaryPayout, slipUpdate } from "./payroll";

const creds = { clientId: "test-client", clientSecret: "test-secret" };

/** A stand-in for Stitch: answers the token endpoint, then each GraphQL call with the next of `answers`. */
function fakeStitch(answers: unknown[], tokenStatus = 200) {
  const calls: { url: string; body: string }[] = [];
  const f = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    calls.push({ url: u, body: String(init?.body ?? "") });
    if (u === STITCH_TOKEN_URL) {
      return new Response(
        JSON.stringify(tokenStatus === 200 ? { access_token: "tok", expires_in: 3600 } : { error: "invalid_client" }),
        { status: tokenStatus }
      );
    }
    return new Response(JSON.stringify(answers.shift()), { status: 200 });
  });
  return { f: f as unknown as typeof fetch, calls };
}

const request: PayoutRequest = {
  amount: 25622.88,
  name: "Sipho Dlamini",
  bankId: "fnb",
  accountNumber: "62000000000",
  accountType: "current",
  nonce: "ps-abc123-1",
  beneficiaryReference: "Salary Dec 2026",
  externalReference: "PS-0002",
};

describe("banks", () => {
  it("knows the banks as people type them", () => {
    expect(stitchBankId("FNB")).toBe("fnb");
    expect(stitchBankId(" First National Bank ")).toBe("fnb");
    expect(stitchBankId("Capitec Bank")).toBe("capitec");
    expect(stitchBankId("standard bank")).toBe("standard_bank");
    expect(stitchBankId("Tyme Bank")).toBe("tymebank");
    expect(stitchBankId("Monopoly Bank")).toBe("");
    expect(stitchBankId("")).toBe("");
  });

  it("offers on the employee form exactly the banks it can pay", () => {
    const html = readFileSync("src/lib/desk/desk.html", "utf8");
    const names = JSON.parse((/const BANK_NAMES=(\[[^\]]*\])/.exec(html)?.[1] ?? "[]").replace(/'/g, '"')) as string[];
    expect(names).toEqual(STITCH_BANKS.map((b) => b.name));
    for (const n of names) expect(stitchBankId(n)).not.toBe("");
  });

  it("reads savings as savings and anything else as current", () => {
    expect(accountTypeOf("savings")).toBe("savings");
    expect(accountTypeOf("Savings account")).toBe("savings");
    expect(accountTypeOf("cheque")).toBe("current");
    expect(accountTypeOf(undefined)).toBe("current");
  });
});

describe("before a payout goes", () => {
  it("passes a complete one", () => {
    expect(payoutProblems(request)).toEqual([]);
  });

  it("names what is missing", () => {
    const p = payoutProblems({ ...request, amount: 0, bankId: "", accountNumber: "12" });
    expect(p).toHaveLength(3);
    expect(p.join(" ")).toMatch(/net pay/);
    expect(p.join(" ")).toMatch(/bank/);
    expect(p.join(" ")).toMatch(/account number/);
  });

  it("keeps the statement reference within 20 characters", () => {
    expect(statementReference("2026-12")).toBe("Salary Dec 2026");
    expect(statementReference("bad")).toBe("Salary");
    expect(statementReference("2026-12").length).toBeLessThanOrEqual(20);
  });
});

describe("talking to Stitch", () => {
  it("asks for a payouts token with the client's own keys", async () => {
    const { f, calls } = fakeStitch([]);
    await expect(stitchToken(creds, f)).resolves.toBe("tok");
    const form = new URLSearchParams(calls[0].body);
    expect(form.get("grant_type")).toBe("client_credentials");
    expect(form.get("client_id")).toBe("test-client");
    expect(form.get("client_secret")).toBe("test-secret");
    expect(form.get("scope")).toContain("client_disbursement");
  });

  it("says refused when the keys are wrong", async () => {
    const { f } = fakeStitch([], 401);
    const err = await stitchToken(creds, f).catch((e) => e);
    expect(err).toBeInstanceOf(StitchError);
    expect(err.refused).toBe(true);
    expect(err.message).toMatch(/invalid_client/);
  });

  it("sends the payout in rand, with the nonce and the account", async () => {
    const { f, calls } = fakeStitch([
      { data: { clientDisbursementCreate: { disbursement: { id: "d-1", status: { __typename: "DisbursementPending" } } } } },
    ]);
    const r = await createPayout(creds, request, f);
    expect(r).toMatchObject({ id: "d-1", state: "pending", status: "Pending" });
    const sent = JSON.parse(calls[1].body);
    expect(calls[1].url).toBe(STITCH_API_URL);
    expect(sent.query).toContain("clientDisbursementCreate");
    expect(sent.variables).toMatchObject({
      amount: { quantity: "25622.88", currency: "ZAR" },
      nonce: "ps-abc123-1",
      bankId: "fnb",
      accountNumber: "62000000000",
      accountType: "current",
      beneficiaryReference: "Salary Dec 2026",
    });
  });

  it("treats a GraphQL error as refused, and no answer as unknown", async () => {
    const refused = await createPayout(creds, request, fakeStitch([{ errors: [{ message: "Insufficient funds" }] }]).f).catch((e) => e);
    expect(refused.refused).toBe(true);
    expect(refused.message).toMatch(/Insufficient funds/);

    const down = vi.fn(async (url: string | URL | Request) => {
      if (String(url) === STITCH_TOKEN_URL) return new Response(JSON.stringify({ access_token: "tok" }));
      throw new TypeError("network down");
    }) as unknown as typeof fetch;
    const unknown = await createPayout(creds, request, down).catch((e) => e);
    expect(unknown).toBeInstanceOf(StitchError);
    expect(unknown.refused).toBe(false);
  });

  it("reads a payout's status back", async () => {
    const { f } = fakeStitch([{ data: { node: { id: "d-1", status: { __typename: "DisbursementCompleted", date: "2026-12-19T10:00:00Z" } } } }]);
    await expect(payoutStatus(creds, "d-1", f)).resolves.toMatchObject({ state: "paid", status: "Completed", date: "2026-12-19T10:00:00Z" });
  });

  it("maps Stitch's statuses", () => {
    expect(payoutState("DisbursementCompleted")).toBe("paid");
    expect(payoutState("DisbursementSubmitted")).toBe("pending");
    expect(payoutState("DisbursementPaused")).toBe("pending");
    expect(payoutState("DisbursementError")).toBe("failed");
    expect(payoutState("DisbursementReversed")).toBe("failed");
  });
});

describe("a payslip's payout", () => {
  const slip = {
    number: "PS-0002",
    period: "2026-12",
    staff: "st-1",
    employee: { name: "Sipho Dlamini", bank: "FNB", account: "620 000 000 00" },
    gross: 30000,
    paye: 4200,
    uif: true,
    additions: [],
    deductions: [],
    status: "Draft",
  };
  const staff = { name: "Sipho Dlamini", bank: "FNB", account: "62000000000", accountType: "savings" };

  it("pays the payslip's net pay into the employee's account as saved now", () => {
    const { request: r, problems, attempt, to } = salaryPayout("ps-1", slip, staff);
    expect(problems).toEqual([]);
    expect(attempt).toBe(1);
    expect(r).toMatchObject({ amount: 25622.88, bankId: "fnb", accountNumber: "62000000000", accountType: "savings", nonce: "ps-1-1" });
    expect(to).toBe("FNB …0000");
  });

  it("falls back to the payslip's account when the employee record is gone", () => {
    expect(salaryPayout("ps-1", slip, null).request.accountNumber).toBe("62000000000");
  });

  it("pays a salary once", () => {
    expect(payBlock(null)).toMatch(/no longer exists/);
    expect(payBlock({ ...slip, status: "Paid" })).toMatch(/already paid/);
    expect(payBlock({ ...slip, payout: { state: "pending" } })).toMatch(/on its way/);
    expect(payBlock({ ...slip, payout: { state: "failed" } })).toBe("");
    expect(payBlock({ ...slip, payout: { state: "unknown" } })).toBe("");
  });

  it("retries an unanswered payout with the same nonce, and a failed one as a new attempt", () => {
    expect(salaryPayout("ps-1", { ...slip, payout: { state: "unknown", attempt: 1 } }, staff).request.nonce).toBe("ps-1-1");
    expect(salaryPayout("ps-1", { ...slip, payout: { state: "failed", attempt: 1 } }, staff).request.nonce).toBe("ps-1-2");
  });

  it("marks the payslip paid only when Stitch says the money landed", () => {
    const base = { attempt: 1, nonce: "ps-1-1", amount: 100, to: "FNB …0000", sentBy: "Me", sentAt: "2026-12-19T08:00:00Z" };
    expect(slipUpdate(payoutRecord(base, { id: "d", state: "pending", status: "Submitted" }))).not.toHaveProperty("status");
    expect(slipUpdate(payoutRecord(base, { id: "d", state: "paid", status: "Completed", date: "2026-12-20T09:00:00Z" }))).toMatchObject({
      status: "Paid",
      paidAt: "2026-12-20",
    });
  });
});
