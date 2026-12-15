import { deskJson, readJson, withDeskCaller } from "@/lib/desk/http";
import { DeskOpError, validateOps } from "@/lib/desk/ops";
import { mutateDesk, readDeskState } from "@/lib/desk/store";

/* Saves a batch of the page's changes. They are recorded under the
   caller's own OrbitOS name: a name sent by the page is ignored. */
export async function POST(req: Request) {
  return withDeskCaller(async (caller) => {
    const body = await readJson(req);
    try {
      const ops = validateOps(body.ops);
      await mutateDesk(caller.orgId, ops, caller.name);
      return deskJson({ state: await readDeskState(caller.orgId), me: caller.name });
    } catch (err) {
      if (err instanceof DeskOpError) return deskJson({ error: err.message }, err.status);
      console.error("[Desk] Could not save:", err);
      return deskJson({ error: "Could not save" }, 500);
    }
  });
}
