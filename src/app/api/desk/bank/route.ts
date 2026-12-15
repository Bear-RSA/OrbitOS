import { deskJson, readJson, withDeskAdmin } from "@/lib/desk/http";
import { changeBank, readBank } from "@/lib/desk/store";
import type { BankChange } from "@/lib/desk/bank";

/* Bank statement books: imported transactions, learned rules, imports. */
export const maxDuration = 30;

const ADMINS_ONLY = "Only an admin can see the bank data";

export async function GET() {
  return withDeskAdmin(ADMINS_ONLY, async (caller) => {
    try {
      return deskJson({ bank: await readBank(caller.orgId) });
    } catch (err) {
      console.error("[Desk] Could not read the bank data:", err);
      return deskJson({ error: "Could not read the bank data" }, 500);
    }
  });
}

export async function POST(req: Request) {
  return withDeskAdmin(ADMINS_ONLY, async (caller) => {
    const body = (await readJson(req)) as BankChange;
    try {
      return deskJson({ bank: await changeBank(caller.orgId, body, caller.name) });
    } catch (err) {
      console.error("[Desk] Could not save the bank data:", err);
      return deskJson({ error: "Could not save the bank data" }, 500);
    }
  });
}
