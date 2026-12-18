import { adminDb } from "@/lib/firebase/admin";
import { summariseWork, type WorkTask } from "./client-work";

/* ------------------------------------------------------------------ */
/*  How far along each client's project is                             */
/*                                                                     */
/*  Read for the desk's client pages (app/api/desk/work) and for the   */
/*  client portal (app/portal). Only projects of `orgId` are returned; */
/*  an id from another workspace is left out, never an error.          */
/* ------------------------------------------------------------------ */

export async function readWork(orgId: string, ids: string[], today: string) {
  if (!ids.length) return {};
  const snaps = await adminDb.getAll(...ids.map((id) => adminDb.collection("projects").doc(id)));
  const found = snaps.filter((s) => s.exists && s.data()?.orgId === orgId);

  const tasksOf = new Map<string, WorkTask[]>(found.map((s) => [s.id, []]));
  const keys = [...tasksOf.keys()];
  for (let i = 0; i < keys.length; i += 30) {
    const chunk = keys.slice(i, i + 30);
    const ts = await adminDb.collection("tasks").where("projectId", "in", chunk).get();
    for (const t of ts.docs) {
      const d = t.data();
      if (d.orgId !== orgId) continue;
      tasksOf.get(d.projectId)?.push({
        title: d.title,
        status: d.status,
        dueDateKey: d.dueDateKey ?? null,
        at: typeof d.createdAt?.toMillis === "function" ? d.createdAt.toMillis() : 0,
      });
    }
  }

  return Object.fromEntries(found.map((s) => [s.id, summariseWork({ id: s.id, ...s.data() }, tasksOf.get(s.id) ?? [], today)]));
}
