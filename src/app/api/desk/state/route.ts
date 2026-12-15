import { deskJson, withDeskCaller } from "@/lib/desk/http";
import { readDeskPeople, whoIn } from "@/lib/desk/people";
import { viewFor } from "@/lib/desk/roles";
import { readDeskState } from "@/lib/desk/store";

/* The sales desk, as much of it as the caller may see (`lib/desk/roles`). `me` is the signed-in
   member's OrbitOS name, which every change they make is recorded under. */
export async function GET() {
  return withDeskCaller(async (caller) => {
    try {
      const [state, people] = await Promise.all([readDeskState(caller.orgId), readDeskPeople(caller.orgId)]);
      const who = whoIn(people, caller.uid);
      return deskJson({
        state: viewFor(state, who),
        me: caller.name,
        role: who.role,
        profile: people.find((p) => p.uid === caller.uid) ?? null,
        team: [...new Set(people.map((p) => p.name))],
      });
    } catch (err) {
      console.error("[Desk] Could not read the desk:", err);
      return deskJson({ error: "Could not read the shared data" }, 500);
    }
  });
}
