/* ------------------------------------------------------------------ */
/*  Stitch Payouts: paying a salary into a South African bank account  */
/*                                                                     */
/*  Each workspace connects its own Stitch account under Settings,     */
/*  Integrations (client id and secret; see lib/payouts/config). The   */
/*  desk's Pay now button then sends a payslip's net pay through       */
/*  Stitch instead of only recording it (app/api/desk/payroll).        */
/*                                                                     */
/*  Stitch is one GraphQL API. A client token comes from its token     */
/*  endpoint with the client credentials grant; a payout is the        */
/*  clientDisbursementCreate mutation, and its progress is read back   */
/*  by id. Orbit asks for the status rather than waiting on a webhook. */
/*                                                                     */
/*  VERIFY BEFORE GOING LIVE: Stitch's documentation refused automated */
/*  reading when this was written, so the request shapes below follow  */
/*  independent working integrations, not the docs themselves. Run     */
/*  Settings, Integrations, Test connection with sandbox keys, then    */
/*  one small payout, and check these against docs.stitch.money:       */
/*    - the token request's audience and scope                         */
/*    - the mutation's input names and the bank ids in STITCH_BANKS    */
/*    - the status type names in payoutState                           */
/*  Everything Stitch-specific is in this file, so a correction is a   */
/*  change here only.                                                  */
/*                                                                     */
/*  No database code here: it is tested on its own (stitch.test.ts),   */
/*  with the network passed in.                                        */
/* ------------------------------------------------------------------ */

export const STITCH_TOKEN_URL = "https://secure.stitch.money/connect/token";
export const STITCH_API_URL = "https://api.stitch.money/graphql";
export const STITCH_SCOPE = "client_disbursement";

/** Banks a payout can go to, with the names people tend to type for them. */
export const STITCH_BANKS: { id: string; name: string; also: string[] }[] = [
  { id: "absa", name: "Absa", also: ["absa bank"] },
  { id: "african_bank", name: "African Bank", also: [] },
  { id: "capitec", name: "Capitec", also: ["capitec bank"] },
  { id: "za_capitec_business", name: "Capitec Business", also: ["capitec business bank"] },
  { id: "discovery_bank", name: "Discovery Bank", also: ["discovery"] },
  { id: "fnb", name: "FNB", also: ["first national bank", "first national", "rmb", "wesbank"] },
  { id: "investec", name: "Investec", also: ["investec bank"] },
  { id: "nedbank", name: "Nedbank", also: ["ned bank"] },
  { id: "standard_bank", name: "Standard Bank", also: ["standardbank", "stanbic"] },
  { id: "tymebank", name: "TymeBank", also: ["tyme bank", "tyme"] },
  { id: "za_bank_zero", name: "Bank Zero", also: ["bankzero"] },
  { id: "za_bidvest", name: "Bidvest Bank", also: ["bidvest"] },
  { id: "sasfin_bank", name: "Sasfin Bank", also: ["sasfin"] },
  { id: "grindrod_bank", name: "Grindrod Bank", also: ["grindrod"] },
  { id: "za_access_bank", name: "Access Bank", also: ["access"] },
  { id: "za_postbank", name: "Postbank", also: ["post bank", "sapo"] },
  { id: "za_hsbc", name: "HSBC South Africa", also: ["hsbc"] },
];

const squash = (v: string) => v.toLowerCase().replace(/[^a-z]/g, "");

/** The Stitch bank id for a bank as typed on an employee's details ("FNB", "Capitec Bank"), or "". */
export function stitchBankId(typed: unknown): string {
  const t = squash(String(typed ?? ""));
  if (!t) return "";
  for (const b of STITCH_BANKS) {
    if ([b.id, b.name, ...b.also].some((n) => squash(n) === t)) return b.id;
  }
  return "";
}

export type AccountType = "current" | "savings";

/** "Savings" or "savings account" is savings; anything else (cheque, current, blank) is current. */
export function accountTypeOf(v: unknown): AccountType {
  return /sav/i.test(String(v ?? "")) ? "savings" : "current";
}

/** Digits only, as banks number accounts. */
export const accountDigits = (v: unknown) => String(v ?? "").replace(/\D/g, "");

/* ---------------- what a payout is ---------------- */

export interface PayoutRequest {
  /** Rand, to the cent. */
  amount: number;
  name: string;
  bankId: string;
  accountNumber: string;
  accountType: AccountType;
  /** Unique per attempt: Stitch makes one payout per nonce, however often it is sent. */
  nonce: string;
  /** Shown on the employee's statement: 20 characters at most. */
  beneficiaryReference: string;
  /** Ours, for finding it again: the payslip number. */
  externalReference: string;
}

/** What is wrong with a payout before it is sent, or [] when it can go. */
export function payoutProblems(p: Partial<PayoutRequest>): string[] {
  const out: string[] = [];
  if (!(typeof p.amount === "number" && p.amount >= 1 && p.amount <= 5_000_000)) out.push("The net pay must be between R1 and R5,000,000");
  if (!String(p.name ?? "").trim()) out.push("The employee's name is missing");
  if (!p.bankId) out.push("Their bank is not one Stitch pays into: set it on their details under Salaries");
  if (!/^\d{6,16}$/.test(p.accountNumber ?? "")) out.push("Their account number is missing or not 6 to 16 digits");
  if (!/^[\w-]{3,80}$/.test(p.nonce ?? "")) out.push("Bad payout reference");
  return out;
}

/** A statement reference within Stitch's 20 characters: "Salary Dec 2026". */
export function statementReference(period: string): string {
  const m = /^(\d{4})-(\d\d)$/.exec(period);
  if (!m) return "Salary";
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m[2] - 1] ?? "";
  return `Salary ${mon} ${m[1]}`.slice(0, 20);
}

/* ---------------- where a payout is ---------------- */

/** pending: with Stitch or the bank; paid: in their account; failed: did not go, and can be tried again. */
export type PayoutState = "pending" | "paid" | "failed";

/** Our state for Stitch's status type name. */
export function payoutState(typename: unknown): PayoutState {
  const t = String(typename ?? "");
  if (t === "DisbursementCompleted") return "paid";
  if (["DisbursementError", "DisbursementCancelled", "DisbursementReversed", "DisbursementFailed"].includes(t)) return "failed";
  return "pending";
}

/** A short label for a status type: "DisbursementSubmitted" is "Submitted". */
export const statusLabel = (typename: unknown) => String(typename ?? "").replace(/^Disbursement/, "") || "Pending";

/* ---------------- the network ---------------- */

export interface StitchCredentials {
  clientId: string;
  clientSecret: string;
}

type Fetch = typeof fetch;

export class StitchError extends Error {
  /** True when Stitch answered and refused: nothing was paid, so it is safe to try again after fixing it. */
  readonly refused: boolean;
  constructor(message: string, refused: boolean) {
    super(message);
    this.name = "StitchError";
    this.refused = refused;
  }
}

const TIMEOUT_MS = 15_000;

async function post(f: Fetch, url: string, init: RequestInit): Promise<{ status: number; body: unknown }> {
  let res: Response;
  try {
    res = await f(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  } catch {
    // Nothing came back, so whether Stitch acted is unknown.
    throw new StitchError("Could not reach Stitch", false);
  }
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return { status: res.status, body };
}

/** A client token for payouts. Throws StitchError when the keys are refused. */
export async function stitchToken(creds: StitchCredentials, f: Fetch = fetch): Promise<string> {
  const form = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: creds.clientId,
    client_secret: creds.clientSecret,
    scope: STITCH_SCOPE,
    audience: STITCH_TOKEN_URL,
  });
  const { status, body } = await post(f, STITCH_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });
  const b = (body ?? {}) as Record<string, unknown>;
  if (status >= 200 && status < 300 && typeof b.access_token === "string") return b.access_token;
  const why = typeof b.error_description === "string" ? b.error_description : typeof b.error === "string" ? b.error : `HTTP ${status}`;
  throw new StitchError(`Stitch refused the keys: ${why}`, status >= 400 && status < 500);
}

async function graphql<T>(token: string, query: string, variables: Record<string, unknown>, f: Fetch): Promise<T> {
  const { status, body } = await post(f, STITCH_API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ query, variables }),
  });
  const b = (body ?? {}) as { data?: T; errors?: { message?: string }[] };
  if (Array.isArray(b.errors) && b.errors.length) {
    throw new StitchError(`Stitch: ${b.errors[0]?.message || "the request was refused"}`, true);
  }
  if (status >= 400 && status < 500) throw new StitchError(`Stitch refused the request (HTTP ${status})`, true);
  if (status >= 500 || !b.data) throw new StitchError(`Stitch had a problem (HTTP ${status})`, false);
  return b.data;
}

export const CREATE_DISBURSEMENT = `mutation CreateDisbursement(
  $amount: MoneyInput!,
  $nonce: String!,
  $externalReference: String,
  $beneficiaryReference: String!,
  $name: String!,
  $accountNumber: String!,
  $accountType: AccountType!,
  $bankId: DisbursementBankBeneficiaryBankId!
) {
  clientDisbursementCreate(input: {
    amount: $amount,
    nonce: $nonce,
    externalReference: $externalReference,
    beneficiaryReference: $beneficiaryReference,
    bankBeneficiary: { name: $name, bankId: $bankId, accountNumber: $accountNumber, accountType: $accountType }
  }) {
    disbursement { id status { __typename ... on DisbursementError { reason } } }
  }
}`;

export const DISBURSEMENT_STATUS = `query DisbursementStatus($id: ID!) {
  node(id: $id) {
    ... on Disbursement { id status { __typename ... on DisbursementCompleted { date } ... on DisbursementError { reason } } }
  }
}`;

type StatusNode = { __typename?: string; date?: string; reason?: string };

export interface PayoutResult {
  id: string;
  state: PayoutState;
  status: string;
  reason?: string;
  date?: string;
}

function result(id: string, s: StatusNode | undefined): PayoutResult {
  return {
    id,
    state: payoutState(s?.__typename),
    status: statusLabel(s?.__typename),
    ...(s?.reason ? { reason: String(s.reason).slice(0, 300) } : {}),
    ...(s?.date ? { date: String(s.date) } : {}),
  };
}

/** Sends a payout. Check payoutProblems first. */
export async function createPayout(creds: StitchCredentials, p: PayoutRequest, f: Fetch = fetch): Promise<PayoutResult> {
  const token = await stitchToken(creds, f);
  const data = await graphql<{ clientDisbursementCreate?: { disbursement?: { id?: string; status?: StatusNode } } }>(
    token,
    CREATE_DISBURSEMENT,
    {
      amount: { quantity: p.amount.toFixed(2), currency: "ZAR" },
      nonce: p.nonce,
      externalReference: p.externalReference.slice(0, 40),
      beneficiaryReference: p.beneficiaryReference.slice(0, 20),
      name: p.name.slice(0, 100),
      accountNumber: p.accountNumber,
      accountType: p.accountType,
      bankId: p.bankId,
    },
    f
  );
  const d = data.clientDisbursementCreate?.disbursement;
  if (!d?.id) throw new StitchError("Stitch did not say what happened to the payout", false);
  return result(d.id, d.status);
}

/** Where a payout is now. */
export async function payoutStatus(creds: StitchCredentials, id: string, f: Fetch = fetch): Promise<PayoutResult> {
  const token = await stitchToken(creds, f);
  const data = await graphql<{ node?: { id?: string; status?: StatusNode } | null }>(token, DISBURSEMENT_STATUS, { id }, f);
  if (!data.node) throw new StitchError("Stitch has no payout with that id", true);
  return result(id, data.node.status);
}
