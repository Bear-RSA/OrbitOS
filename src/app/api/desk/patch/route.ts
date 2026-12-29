import { cleanBusinessEmails } from "@/lib/desk/business-emails";
import { deskJson, readJson, withDeskCaller } from "@/lib/desk/http";
import { DeskOpError, validateOps } from "@/lib/desk/ops";
import { readDeskWho } from "@/lib/desk/people";
import { isDeskAdmin, viewFor } from "@/lib/desk/roles";
import { mutateDesk, readDeskCollections, readDeskState } from "@/lib/desk/store";
import { payrollRefusal } from "@/lib/desk/plan-gates";
import { cleanPipeline } from "@/lib/desk/pipeline";
import { cleanBrand } from "@/lib/desk/paper-look";
import { cleanTargets } from "@/lib/desk/targets";
import { paidPortalOf } from "@/lib/desk/paid-portals";
import { planLimit, resolveOrgPlan } from "@/lib/auth/permissions";

/** Records whose number must be unique within the workspace, by collection. */
const NUMBERED: Record<string, string> = { invoices: "Invoice", receipts: "Receipt", payslips: "Payslip" };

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
      // Sales targets, saved whole as whole numbers (lib/desk/targets).
      for (const op of ops) {
        if (op.col !== "settings" || op.id !== "targets") continue;
        if (op.del) continue;
        if (op.push || !op.set) return deskJson({ error: "Save the targets from the overview, Set targets" }, 400);
        op.set = { name: "Sales targets", ...cleanTargets(op.set) };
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
      // Numbers are worked out on the page, so two people can reach for the same next number at once:
      // a number another invoice, receipt or payslip already carries is refused (VAT invoices must be unique).
      const numbered = ops.filter(
        (op) => NUMBERED[op.col] && op.set && typeof op.set === "object" && typeof (op.set as Record<string, unknown>).number === "string" && (op.set as Record<string, unknown>).number
      );
      if (numbered.length) {
        const cols = [...new Set(numbered.map((op) => op.col))];
        const existing = await readDeskCollections(caller.orgId, cols);
        for (const op of numbered) {
          const no = String((op.set as Record<string, unknown>).number).trim();
          // A record keeping the number it already has is fine, even where older records share it.
          if (existing[op.col].some((d) => String(d.id) === op.id && String(d.number || "").trim() === no)) continue;
          const clash = existing[op.col].some((d) => String(d.id) !== op.id && String(d.number || "").trim() === no) ||
            numbered.some((o) => o !== op && o.col === op.col && o.id !== op.id && String((o.set as Record<string, unknown>).number).trim() === no);
          if (clash) return deskJson({ error: `${NUMBERED[op.col]} number ${no} is already used. Refresh the page to get the next number.` }, 409);
        }
      }
      // A new tender that applies through a paid portal is never added (lib/desk/paid-portals). It is left
      // out of the save, so one in an uploaded list does not stop the rest, and the page is told which.
      const refused: { id: string; name: string; portal: string }[] = [];
      const keep = ops.filter((op) => {
        if (op.col !== "leads" || op.del || !op.set || typeof op.set !== "object") return true;
        const portal = paidPortalOf(op.set);
        if (!portal) return true;
        refused.push({ id: op.id, name: String(op.set.name || op.id).slice(0, 90), portal });
        return false;
      });
      const who = await readDeskWho(caller.orgId, caller.uid);
      const done = keep.length ? await mutateDesk(caller.orgId, keep, caller.name, who) : { changed: [], history: [] };
      const extra = refused.length ? { refused } : {};
      // An admin sees the whole desk, so the records this save touched are all the page needs to stay current:
      // re-reading and sending every lead on each click costs thousands of reads and megabytes. An employee's
      // view depends on which leads are theirs, which a change can alter, so they still get their whole view.
      if (isDeskAdmin(who)) return deskJson({ changes: done.changed, history: done.history, me: caller.name, role: who.role, ...extra });
      return deskJson({ state: viewFor(await readDeskState(caller.orgId), who), me: caller.name, role: who.role, ...extra });
    } catch (err) {
      if (err instanceof DeskOpError) return deskJson({ error: err.message }, err.status);
      console.error("[Desk] Could not save:", err);
      return deskJson({ error: "Could not save" }, 500);
    }
  });
}
