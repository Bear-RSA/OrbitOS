import { deskJson, readJson, withDeskAdmin } from "@/lib/desk/http";
import { DESK_ID } from "@/lib/desk/ops";
import { readDeskWho } from "@/lib/desk/people";
import { viewFor } from "@/lib/desk/roles";
import { mutateDesk, readDeskItem, readDeskState } from "@/lib/desk/store";
import { readStitchCredentials } from "@/lib/payouts/config";
import { planAllows, resolveOrgPlan } from "@/lib/auth/permissions";

const PAYOUTS_OFF = "Paying salaries out through Stitch comes with Growth and Business. You can still mark salaries paid by hand.";
import { payBlock, payoutRecord, salaryPayout, slipUpdate, type SlipPayout } from "@/lib/payouts/payroll";
import { createPayout, payoutStatus, StitchError } from "@/lib/payouts/stitch";

/* ------------------------------------------------------------------ */
/*  /api/desk/payroll: Pay now through Stitch                          */
/*                                                                     */
/*  GET   whether this workspace pays salaries through Stitch (keys    */
/*        saved and switched on under Settings, Integrations).         */
/*  POST  { action: "pay", slip }   sends the payslip's net pay;       */
/*        { action: "check", slip } asks Stitch where it is now.       */
/*                                                                     */
/*  Desk admins only. The amount and account come from the saved       */
/*  payslip and employee, never from the request (lib/payouts/payroll).*/
/*  Both answer with the desk state, as /api/desk/patch does.          */
/* ------------------------------------------------------------------ */

export const maxDuration = 30;

const ADMINS_ONLY = "Only an admin can pay salaries";

export async function GET() {
  return withDeskAdmin(ADMINS_ONLY, async (caller) => {
    try {
      if (!planAllows(await resolveOrgPlan(caller.orgId), "payouts")) return deskJson({ stitch: false, plan: PAYOUTS_OFF });
      return deskJson({ stitch: (await readStitchCredentials(caller.orgId)) !== null });
    } catch (err) {
      console.error("[Payroll] Could not read the Stitch settings:", err);
      return deskJson({ stitch: false });
    }
  });
}

export async function POST(req: Request) {
  return withDeskAdmin(ADMINS_ONLY, async (caller) => {
    const body = await readJson(req);
    const slipId = String(body.slip ?? "");
    const action = body.action;
    if (!DESK_ID.test(slipId) || (action !== "pay" && action !== "check")) return deskJson({ error: "Bad request" }, 400);

    if (!planAllows(await resolveOrgPlan(caller.orgId), "payouts")) return deskJson({ error: PAYOUTS_OFF }, 403);
    const creds = await readStitchCredentials(caller.orgId);
    if (!creds) return deskJson({ error: "Stitch is not connected. The workspace owner connects it under Settings, Integrations." }, 409);

    const who = await readDeskWho(caller.orgId, caller.uid);
    const answer = async (extra: Record<string, unknown>, status = 200) =>
      deskJson({ ...extra, state: viewFor(await readDeskState(caller.orgId), who), me: caller.name, role: who.role }, status);
    const save = (set: Record<string, unknown>) => mutateDesk(caller.orgId, [{ col: "payslips", id: slipId, set }], caller.name, who);

    const slip = await readDeskItem(caller.orgId, "payslips", slipId);

    if (action === "check") {
      const before = slip?.payout as SlipPayout | undefined;
      if (!slip || !before?.id) return deskJson({ error: "This payslip has no Stitch payout to check" }, 404);
      if (before.state === "paid") return answer({ payout: before });
      try {
        const r = await payoutStatus(creds, before.id);
        const payout = { ...payoutRecord(before, r), checkedAt: new Date().toISOString() };
        await save(slipUpdate(payout));
        return answer({ payout });
      } catch (err) {
        if (err instanceof StitchError) return deskJson({ error: err.message }, 502);
        console.error("[Payroll] Could not check a payout:", err);
        return deskJson({ error: "Could not check the payout" }, 500);
      }
    }

    const blocked = payBlock(slip);
    if (blocked) return deskJson({ error: blocked }, 409);
    const staffId = String(slip!.staff ?? "");
    const staff = DESK_ID.test(staffId) ? await readDeskItem(caller.orgId, "salaries", staffId) : null;
    const { request, problems, attempt, to } = salaryPayout(slipId, slip!, staff);
    if (problems.length) return deskJson({ error: problems.join(". ") + "." }, 400);

    const base = { attempt, nonce: request.nonce, amount: request.amount, to, sentBy: caller.name, sentAt: new Date().toISOString() };
    // Recorded before Stitch is called, as an outcome not yet known: if this stops halfway, the
    // next press reuses the nonce, and Stitch makes one payout of a nonce however often it is sent.
    await save({ payout: { provider: "stitch", ...base, state: "unknown", status: "Sending" } satisfies SlipPayout });

    try {
      const payout = payoutRecord(base, await createPayout(creds, request));
      await save(slipUpdate(payout));
      return answer({ payout });
    } catch (err) {
      const refused = err instanceof StitchError && err.refused;
      const reason = err instanceof StitchError ? err.message : "Could not reach Stitch";
      if (!(err instanceof StitchError)) console.error("[Payroll] Payout failed:", err);
      // Refused: nothing was paid, so it can be fixed and tried again as a new attempt.
      // No answer: it may have gone. A retry reuses the nonce, so Stitch pays it at most once.
      const payout: SlipPayout = { provider: "stitch", ...base, state: refused ? "failed" : "unknown", status: refused ? "Refused" : "No answer", reason };
      await save({ payout });
      // 200 with the state, so the page shows the failure on the payslip as well as the message.
      return answer({ payout, error: refused ? reason : `${reason}. Press Pay now again: Stitch pays it at most once.` });
    }
  });
}
