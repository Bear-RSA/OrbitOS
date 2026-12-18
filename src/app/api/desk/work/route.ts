import { createProjectAction } from "@/app/actions/projects";
import { adminDb } from "@/lib/firebase/admin";
import { parseClientSetup, parseWorkIds, summariseWork, type WorkTask } from "@/lib/desk/client-work";
import { deskJson, readJson, withDeskCaller } from "@/lib/desk/http";
import { DeskOpError } from "@/lib/desk/ops";
import { readDeskWho } from "@/lib/desk/people";
import { canSeeLead, viewFor } from "@/lib/desk/roles";
import { mutateDesk, readDeskLead, readDeskState } from "@/lib/desk/store";
import { createTask } from "@/lib/tasks/core";
import { toDateKeyInZone } from "@/lib/utils/dates";
import { WORKSPACE_TIMEZONE } from "@/lib/utils/sast";

/* ------------------------------------------------------------------ */
/*  A won client's project (lib/desk/client-work)                      */
/*                                                                     */
/*  GET  ?ids=a,b   how far along each linked project is, for the      */
/*                  client list and page.                              */
/*  POST            sets up a won client's project with its tasks and  */
/*                  links it to the lead.                              */
/*                                                                     */
/*  Both need the Projects page as well as the desk: someone without   */
/*  it sees no project details and cannot make one.                    */
/* ------------------------------------------------------------------ */

const NO_PROJECTS = "Your access does not include Projects, so the project cannot be set up from here.";

export async function GET(req: Request) {
  return withDeskCaller(async (caller) => {
    if (!caller.pages.includes("projects")) return deskJson({ projects: {}, noProjects: true });
    const ids = parseWorkIds(new URL(req.url).searchParams.get("ids"));
    if (!ids.length) return deskJson({ projects: {} });
    try {
      const snaps = await adminDb.getAll(...ids.map((id) => adminDb.collection("projects").doc(id)));
      const found = snaps.filter((s) => s.exists && s.data()?.orgId === caller.orgId);

      const tasksOf = new Map<string, WorkTask[]>(found.map((s) => [s.id, []]));
      const keys = [...tasksOf.keys()];
      for (let i = 0; i < keys.length; i += 30) {
        const chunk = keys.slice(i, i + 30);
        const ts = await adminDb.collection("tasks").where("projectId", "in", chunk).get();
        for (const t of ts.docs) {
          const d = t.data();
          if (d.orgId !== caller.orgId) continue;
          tasksOf.get(d.projectId)?.push({
            title: d.title,
            status: d.status,
            dueDateKey: d.dueDateKey ?? null,
            at: typeof d.createdAt?.toMillis === "function" ? d.createdAt.toMillis() : 0,
          });
        }
      }

      const today = toDateKeyInZone(new Date(), WORKSPACE_TIMEZONE);
      const projects = Object.fromEntries(
        found.map((s) => [s.id, summariseWork({ id: s.id, ...s.data() }, tasksOf.get(s.id) ?? [], today)])
      );
      return deskJson({ projects });
    } catch (err) {
      console.error("[Desk] Could not read client projects:", err);
      return deskJson({ error: "Could not read the projects" }, 500);
    }
  });
}

export async function POST(req: Request) {
  return withDeskCaller(async (caller) => {
    if (!caller.pages.includes("projects")) return deskJson({ error: NO_PROJECTS }, 403);
    const setup = parseClientSetup(await readJson(req));
    if ("error" in setup) return deskJson({ error: setup.error }, 400);

    try {
      const who = await readDeskWho(caller.orgId, caller.uid);
      const lead = await readDeskLead(caller.orgId, setup.lead);
      if (!lead || !canSeeLead(lead, who)) return deskJson({ error: "That client is not on your desk." }, 404);

      if (typeof lead.project === "string" && lead.project) {
        const existing = await adminDb.collection("projects").doc(lead.project).get();
        if (existing.exists && existing.data()?.orgId === caller.orgId) {
          return deskJson({ error: "This client already has a project.", projectId: lead.project }, 409);
        }
      }

      const clientName = String(lead.name || "the client").slice(0, 120);
      const made = await createProjectAction({
        name: setup.name,
        description: `Work for ${clientName}, set up when the deal was won on the sales desk.`,
      });
      if (!made.success || !made.projectId) return deskJson({ error: made.error || "Could not make the project." }, 400);
      const projectId = made.projectId;
      await adminDb.collection("projects").doc(projectId).update({ client: { lead: setup.lead, name: clientName } });

      // One at a time, so each lands in the activity feed in the order given.
      const actor = { uid: caller.uid, orgId: caller.orgId, name: caller.name };
      let added = 0;
      for (const t of setup.tasks) {
        const r = await createTask(actor, { projectId, title: t.title, description: "", assignedTo: [], dueDate: t.due });
        if (r.success) added++;
        else console.warn("[Desk] A setup task was not added:", r.error);
      }

      const n = `${added} task${added === 1 ? "" : "s"}`;
      await mutateDesk(
        caller.orgId,
        [
          {
            col: "leads",
            id: setup.lead,
            set: { project: projectId, projectAt: new Date().toISOString() },
            push: { field: "log", item: { text: `Project "${setup.name}" set up in Projects with ${n}` } },
          },
        ],
        caller.name,
        who
      );

      return deskJson({ projectId, added, state: viewFor(await readDeskState(caller.orgId), who), me: caller.name, role: who.role });
    } catch (err) {
      if (err instanceof DeskOpError) return deskJson({ error: err.message }, err.status);
      console.error("[Desk] Could not set up the client's project:", err);
      return deskJson({ error: "Could not set up the project" }, 500);
    }
  });
}
