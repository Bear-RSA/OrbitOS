import { cleanBusinessEmails } from "@/lib/desk/business-emails";
import { deskJson, readJson, withDeskCaller } from "@/lib/desk/http";
import { DeskOpError, validateOps } from "@/lib/desk/ops";
import { readDeskWho } from "@/lib/desk/people";
import { viewFor } from "@/lib/desk/roles";
import { mutateDesk, readDeskCollections, readDeskState } from "@/lib/desk/store";
import { payrollRefusal } from "@/lib/desk/plan-gates";
import { cleanPipeline } from "@/lib/desk/pipeline";
import { cleanBrand } from "@/lib/desk/paper-look";
import { planLimit, resolveOrgPlan } from "@/lib/auth/permissions";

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
      // A pipeline is saved whole, and only one that checks out: every stage named, one start, a won and a lost.
      for (const op of ops) {
        if (op.col !== "settings" || op.id !== "pipeline") continue;
        if (op.del || op.push || !op.set) return deskJson({ error: "Save the pipeline from Settings, Pipeline" }, 400);
        const p = cleanPipeline(op.set);
        if ("error" in p) return deskJson({ error: p.error }, 400);
        op.set = { name: "Pipeline", ...p };
      }
      // The logo has its own route (/api/desk/brand); the rest of the branding is checked here.
      for (const op of ops) {
        if (op.col !== "settings") continue;
        if (op.id === "logo") return deskJson({ error: "Change the logo under Settings, Branding" }, 400);
        if (op.id !== "brand") continue;
        if (op.del) continue;
        if (op.push || !op.set) return deskJson({ error: "Save the branding from Settings, Branding" }, 400);
        op.set = { name: "Branding", ...cleanBrand(op.set) };
      }
      // The accounts and outreach addresses, saved whole and only when both read as email addresses.
      for (const op of ops) {
        if (op.col !== "settings" || op.id !== "emails") continue;
        if (op.del) continue;
        if (op.push || !op.set) return deskJson({ error: "Save the addresses from Settings, Business emails" }, 400);
        const e = cleanBusinessEmails(op.set);
        if ("error" in e) return deskJson({ error: e.error }, 400);
        op.set = { name: "Business emails", ...e };
      }
      // The plan's payroll: none on Free, and a headcount on the others.
      if (ops.some((op) => op.col === "salaries" || op.col === "payslips")) {
        const limit = planLimit(await resolveOrgPlan(caller.orgId), "maxPayrollEmployees");
        if (limit !== -1) {
          const { salaries } = await readDeskCollections(caller.orgId, ["salaries"]);
          const refusal = payrollRefusal(ops, new Set(salaries.map((d) => String(d.id))), limit);
          if (refusal) return deskJson({ error: refusal, plan: "payroll" }, 403);
        }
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
