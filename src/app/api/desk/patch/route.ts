import { deskJson, readJson, withDeskCaller } from "@/lib/desk/http";
import { DeskOpError, validateOps } from "@/lib/desk/ops";
import { readDeskWho } from "@/lib/desk/people";
import { viewFor } from "@/lib/desk/roles";
import { mutateDesk, readDeskState } from "@/lib/desk/store";

/* Saves a batch of the page's changes. They are recorded under the
   caller's own OrbitOS name: a name sent by the page is ignored. */
export async function POST(req: Request) {
  return withDeskCaller(async (caller) => {
    const body = await readJson(req);
    try {
      const ops = validateOps(body.ops);
      // Reminder settings name whose mailbox the morning run sends from: /api/desk/reminders only.
      if (ops.some((op) => op.col === "settings" && op.id === "reminders")) {
        return deskJson({ error: "Change payment reminders under Invoice settings" }, 400);
      }
      // A salary payout is recorded by /api/desk/payroll from Stitch's answer, never by a page.
      if (ops.some((op) => op.col === "payslips" && op.set && typeof op.set === "object" && "payout" in op.set)) {
        return deskJson({ error: "Payouts are recorded by Pay now" }, 400);
      }
      const who = await readDeskWho(caller.orgId, caller.uid);
      await mutateDesk(caller.orgId, ops, caller.name, who);
      return deskJson({ state: viewFor(await readDeskState(caller.orgId), who), me: caller.name, role: who.role });
    } catch (err) {
      if (err instanceof DeskOpError) return deskJson({ error: err.message }, err.status);
      console.error("[Desk] Could not save:", err);
      return deskJson({ error: "Could not save" }, 500);
    }
  });
}
