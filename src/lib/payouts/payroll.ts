import { cleanPayslip, payslipTotals } from "@/lib/desk/payslip";
import { toDateKeyInZone } from "@/lib/utils/dates";
import { WORKSPACE_TIMEZONE } from "@/lib/utils/sast";
import {
  accountDigits,
  accountTypeOf,
  payoutProblems,
  statementReference,
  stitchBankId,
  type PayoutRequest,
  type PayoutResult,
} from "./stitch";

/* ------------------------------------------------------------------ */
/*  A payslip's salary payout                                          */
/*                                                                     */
/*  What Pay now sends, worked out on the server from the payslip and  */
/*  the employee's details as saved, never from figures the page sent. */
/*  The amount is the payslip's net pay (payslipTotals); the account   */
/*  is the employee's current one under Salaries.                      */
/*                                                                     */
/*  The payslip carries the payout as `payout`. Only the server writes */
/*  it (app/api/desk/patch refuses it from a page). A payout that is   */
/*  sending, unknown, pending or paid blocks another: one salary is    */
/*  paid once. After a failure the next try is a new attempt with a   */
/*  new nonce; after an unknown outcome (no answer from Stitch) the    */
/*  retry reuses the nonce, so Stitch makes at most one payout of it.  */
/* ------------------------------------------------------------------ */

export type SlipPayoutState = "unknown" | "pending" | "paid" | "failed";

export interface SlipPayout {
  provider: "stitch";
  state: SlipPayoutState;
  /** Stitch's own word for where it is: Pending, Submitted, Completed, Error… */
  status: string;
  id?: string;
  attempt: number;
  nonce: string;
  amount: number;
  /** The account it went to, for the record: bank and last 4 digits only. */
  to: string;
  reason?: string;
  sentAt: string;
  sentBy: string;
  checkedAt?: string;
  paidOn?: string;
}

type Doc = Record<string, unknown>;

const asPayout = (v: unknown): SlipPayout | null => (v && typeof v === "object" ? (v as SlipPayout) : null);

/** Why this payslip cannot be paid through Stitch now, or "" when it can. */
export function payBlock(slip: Doc | null): string {
  if (!slip) return "That payslip no longer exists";
  if (slip.status === "Paid") return "This payslip is already paid";
  const p = asPayout(slip.payout);
  if (p && p.state === "pending") return "This salary is already on its way";
  if (p && p.state === "paid") return "This salary has been paid";
  return "";
}

/** The payout for a payslip, with anything that stops it going. */
export function salaryPayout(
  slipId: string,
  slip: Doc,
  staff: Doc | null
): { request: PayoutRequest; problems: string[]; attempt: number; to: string } {
  const p = cleanPayslip(slip);
  const before = asPayout(slip.payout);
  // A retry after no answer keeps the nonce; after a failure it is a new attempt.
  const attempt = before ? (before.state === "unknown" ? before.attempt : (before.attempt || 0) + 1) : 1;
  const bankTyped = String(staff?.bank ?? p.employee.bank ?? "");
  const accountNumber = accountDigits(staff?.account ?? p.employee.account);
  const request: PayoutRequest = {
    amount: payslipTotals(p).net,
    name: String(staff?.name ?? p.employee.name ?? "").trim(),
    bankId: stitchBankId(bankTyped),
    accountNumber,
    accountType: accountTypeOf(staff?.accountType),
    nonce: `${slipId}-${attempt}`.replace(/[^\w-]/g, "").slice(0, 80),
    beneficiaryReference: statementReference(p.period),
    externalReference: p.number || slipId,
  };
  const to = `${bankTyped.trim() || "Bank"} …${accountNumber.slice(-4)}`;
  return { request, problems: payoutProblems(request), attempt, to };
}

/** The payout record after Stitch answered. */
export function payoutRecord(
  base: { attempt: number; nonce: string; amount: number; to: string; sentBy: string; sentAt: string },
  r: PayoutResult
): SlipPayout {
  return {
    provider: "stitch",
    ...base,
    state: r.state,
    status: r.status,
    id: r.id,
    ...(r.reason ? { reason: r.reason } : {}),
    ...(r.state === "paid" ? { paidOn: (r.date || base.sentAt).slice(0, 10) } : {}),
  };
}

/** The payslip fields to set for a payout as it now stands. */
export function slipUpdate(payout: SlipPayout): Doc {
  return payout.state === "paid"
    ? { payout, status: "Paid", paidAt: payout.paidOn || toDateKeyInZone(new Date(), WORKSPACE_TIMEZONE) }
    : { payout };
}
