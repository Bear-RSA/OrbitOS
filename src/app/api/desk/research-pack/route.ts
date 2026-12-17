import { deskJson, withDeskCaller } from "@/lib/desk/http";
import pack from "@/lib/desk/research-pack.json";

/* ------------------------------------------------------------------ */
/*  The researched website-revamp leads, for the desk's leads import    */
/*  Every lead was checked on its own website; the desk merges them     */
/*  into the live list with the same rules as an uploaded file.         */
/* ------------------------------------------------------------------ */

export async function GET() {
  return withDeskCaller(async () => deskJson(pack));
}
