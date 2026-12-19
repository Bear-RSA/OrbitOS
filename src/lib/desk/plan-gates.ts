import type { DeskOp } from "./ops";

/* ------------------------------------------------------------------ */
/*  What a plan lets the desk save                                     */
/*                                                                     */
/*  Payroll is counted in employees: the salaries collection holds one */
/*  document per person on payroll. A plan with 0 has no payroll at    */
/*  all; any other number caps how many people can be on it. -1 means  */
/*  the plan does not narrow it (enforcement off, the home workspace,  */
/*  or Enterprise). Pure, so it is tested on its own.                  */
/* ------------------------------------------------------------------ */

export const PAYROLL_OFF = "Payroll comes with Starter (5 employees), Growth (15) and Business (50). See the plans to add it.";

export const payrollFull = (limit: number) =>
  `Your plan includes ${limit} employee${limit === 1 ? "" : "s"} on payroll. Add more as an extra (R30 each a month) or move up a plan.`;

/** Why these changes can't be saved under the plan's payroll limit, or null when they can. */
export function payrollRefusal(ops: DeskOp[], existing: Set<string>, limit: number): string | null {
  if (limit === -1) return null;
  const payroll = ops.filter((op) => op.col === "salaries" || op.col === "payslips");
  if (!payroll.length) return null;
  if (limit === 0) return payroll.every((op) => op.del) ? null : PAYROLL_OFF;

  const after = new Set(existing);
  let adds = false;
  for (const op of ops) {
    if (op.col !== "salaries") continue;
    if (op.del) after.delete(op.id);
    else if (!after.has(op.id)) {
      after.add(op.id);
      adds = true;
    }
  }
  // Someone already over the limit (a plan that shrank) can still edit and remove people, just not add.
  return adds && after.size > limit ? payrollFull(limit) : null;
}
