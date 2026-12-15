import { deskJson, readJson, withDeskCaller } from "@/lib/desk/http";
import { readDeskMail, readDeskPeople, saveDeskUser, whoIn, type DeskUserFields } from "@/lib/desk/people";
import { seal } from "@/lib/desk/seal";

/* ------------------------------------------------------------------ */
/*  The desk's team                                                    */
/*                                                                     */
/*  GET                    everyone, with their desk settings          */
/*  POST action "save"     an admin sets access, title and commission  */
/*  POST action "profile"  a member connects their own Zoho mailbox    */
/*                                                                     */
/*  People join, leave and change passwords in OrbitOS, not here.      */
/* ------------------------------------------------------------------ */

const HOSTS = new Set([
  "smtppro.zoho.com",
  "smtp.zoho.com",
  "smtppro.zoho.eu",
  "smtp.zoho.eu",
  "smtppro.zoho.in",
  "smtp.zoho.in",
  "smtppro.zoho.com.au",
  "smtp.zoho.com.au",
]);
const num = (v: unknown, max: number) => Math.max(0, Math.min(max, Number(v) || 0));
const txt = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);

async function payload(orgId: string, uid: string) {
  const people = await readDeskPeople(orgId);
  const admin = whoIn(people, uid).role === "admin";
  return {
    users: people.map((p) =>
      admin || p.uid === uid ? { ...p, active: true } : { uid: p.uid, name: p.name, role: p.role, active: true }
    ),
    profile: people.find((p) => p.uid === uid) ?? null,
  };
}

export async function GET() {
  return withDeskCaller(async (caller) => {
    try {
      return deskJson(await payload(caller.orgId, caller.uid));
    } catch (err) {
      console.error("[Desk] Could not read the team:", err);
      return deskJson({ error: "Could not read the team" }, 500);
    }
  });
}

export async function POST(req: Request) {
  return withDeskCaller(async (caller) => {
    const b = await readJson(req);
    try {
      if (b.action === "save") {
        const people = await readDeskPeople(caller.orgId);
        if (whoIn(people, caller.uid).role !== "admin") {
          return deskJson({ error: "Only an admin can manage the team" }, 403);
        }
        const person = people.find((p) => p.uid === b.uid);
        if (!person) return deskJson({ error: "That person is not in this workspace" }, 404);

        const fields: DeskUserFields = {};
        if ((b.role === "admin" || b.role === "employee") && b.role !== person.role) {
          if (person.locked) return deskJson({ error: "A workspace Owner is always an admin" }, 400);
          if (person.uid === caller.uid) return deskJson({ error: "You cannot remove your own admin access" }, 400);
          fields.role = b.role;
        }
        if (b.title !== undefined && !person.founder) fields.title = txt(b.title, 60);
        if (b.rate !== undefined) fields.rate = num(b.rate, 100);
        if (b.flat !== undefined) fields.flat = num(b.flat, 1e6);
        await saveDeskUser(caller.orgId, person.uid, fields);
        return deskJson(await payload(caller.orgId, caller.uid));
      }

      if (b.action === "profile") {
        const user = txt(b.mailUser, 120);
        if (!user) {
          await saveDeskUser(caller.orgId, caller.uid, { mail: null });
          return deskJson(await payload(caller.orgId, caller.uid));
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user)) {
          return deskJson({ error: "Enter your full Zoho email address" }, 400);
        }
        // The saved password belongs to the saved address; a new address needs its own.
        const saved = await readDeskMail(caller.orgId, caller.uid);
        const pass = b.mailPass ? seal(String(b.mailPass).slice(0, 200)) : saved?.user === user ? saved.pass : "";
        if (!pass) return deskJson({ error: "Paste the app password for this mailbox" }, 400);

        const host = HOSTS.has(String(b.mailHost)) ? String(b.mailHost) : saved?.host || "smtppro.zoho.com";
        await saveDeskUser(caller.orgId, caller.uid, { mail: { host, user, pass } });
        return deskJson(await payload(caller.orgId, caller.uid));
      }

      return deskJson({ error: "Unknown action" }, 400);
    } catch (err) {
      console.error("[Desk] Could not save the team settings:", err);
      return deskJson({ error: "Could not save the team settings" }, 500);
    }
  });
}
