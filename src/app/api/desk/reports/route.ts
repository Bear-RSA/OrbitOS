import { isDeskOrg } from "@/lib/desk/access";
import { deskJson, withDeskAdmin } from "@/lib/desk/http";
import { deskReports, type DeskBooks } from "@/lib/desk/reports";
import { readDeskCollections } from "@/lib/desk/store";
import { toDateKeyInZone } from "@/lib/utils/dates";
import { WORKSPACE_TIMEZONE } from "@/lib/utils/sast";

/* The owner's reports (lib/desk/reports): cash forecast, sales by rep, getting paid, and
   payroll against money in. Admins only, like the rest of the company's money. */
export async function GET() {
  return withDeskAdmin("Only an admin can see the reports", async (caller) => {
    try {
      const books = (await readDeskCollections(caller.orgId, ["leads", "proposals", "invoices", "money", "payslips", "settings"])) as unknown as DeskBooks;
      return deskJson(deskReports(books, toDateKeyInZone(new Date(), WORKSPACE_TIMEZONE), isDeskOrg(caller.orgId)));
    } catch (err) {
      console.error("[Desk] Could not build the reports:", err);
      return deskJson({ error: "Could not build the reports" }, 500);
    }
  });
}
