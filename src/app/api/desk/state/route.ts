import { deskJson, withDeskCaller } from "@/lib/desk/http";
import { readDeskState, readTeamNames } from "@/lib/desk/store";

/* The whole sales desk, as the page draws it. `me` is the signed-in
   member's OrbitOS name, which every change they make is recorded under. */
export async function GET() {
  return withDeskCaller(async (caller) => {
    try {
      const [state, team] = await Promise.all([readDeskState(caller.orgId), readTeamNames(caller.orgId)]);
      return deskJson({ state, me: caller.name, team });
    } catch (err) {
      console.error("[Desk] Could not read the desk:", err);
      return deskJson({ error: "Could not read the shared data" }, 500);
    }
  });
}
