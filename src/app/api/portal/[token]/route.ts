import { NextResponse } from "next/server";
import { DESK_ID } from "@/lib/desk/ops";
import { cleanPortalMessage, portalAcceptOps } from "@/lib/desk/portal";
import { openPortal, portalToday, readPortal } from "@/lib/desk/portal-store";
import { DAY, hostFor, notify, txt } from "@/lib/desk/respond";
import { mutateDesk } from "@/lib/desk/store";

/* ------------------------------------------------------------------ */
/*  /api/portal/<token>: what a client can do on their portal          */
/*                                                                     */
/*  POST {action: "accept", proposal, name, agree}                     */
/*       the proposal Accepted, the lead to Quote accepted (unless it  */
/*       is further along), and the lead's owner emailed               */
/*  POST {action: "message", name, message}                            */
/*       a note on the lead, and the owner emailed                     */
/*                                                                     */
/*  The token is the key (lib/desk/portal); it only ever changes the   */
/*  one client it belongs to.                                          */
/* ------------------------------------------------------------------ */

export const maxDuration = 30;

/** The portal acts for the client; the ops below are all it can make. */
const PORTAL = { role: "admin" as const, user: null };

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const fail = (message: string, status = 400) => Object.assign(new Error(message), { status });

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const open = await openPortal(token);
    if (!open) throw fail("This link is no longer working. Ask us for a new one.", 404);
    const { orgId, lead } = open;

    let q: Record<string, unknown> = {};
    try {
      q = (await req.json()) as Record<string, unknown>;
    } catch {
      q = {};
    }
    if (txt(q.website, 10)) return json({ ok: true, message: "Thank you." }); // bots fill the hidden field

    const log = Array.isArray(lead.log) ? (lead.log as Array<{ portal?: boolean; t?: string }>) : [];
    if (log.filter((x) => x && x.portal && Date.parse(String(x.t)) > Date.now() - DAY).length >= 10)
      throw fail("We have your messages. Please call or email us if it is urgent.", 429);

    const today = portalToday();
    const link = (process.env.NEXT_PUBLIC_APP_URL || "https://www.orbit-os.co.za") + "/desk#clients/" + encodeURIComponent(String(lead.id));
    const client = String(lead.name || "A client");

    if (q.action === "accept") {
      const name = txt(q.name, 80);
      if (name.length < 2) throw fail("Please add your full name");
      if (q.agree !== true) throw fail("Tick the box to accept");
      const id = String(q.proposal || "");
      const { view, pipe } = await readPortal(orgId, lead);
      const p = DESK_ID.test(id) ? view.proposals.find((x) => x.id === id) : undefined;
      if (!p) throw fail("That proposal is not here any more.", 404);
      if (p.status === "Accepted") return json({ ok: true, message: "This proposal is already accepted. Thank you." });
      if (p.status !== "Sent") throw fail(p.status === "Expired" ? "This proposal has expired. Send us a message and we will update it." : "This proposal can no longer be accepted.", 409);

      await mutateDesk(orgId, portalAcceptOps(lead, p, name, today, pipe), "Client portal: " + name.slice(0, 40), PORTAL);
      const host = await hostFor(orgId, lead);
      const sent = await notify(host, `Proposal accepted: ${client}`, `${name} accepted the proposal for ${client} on their client portal.\n\nNext: send the deposit invoice.\n${link}`);
      return json({ ok: true, message: `Thank you, ${name.split(" ")[0]}. We will be in touch with the next steps and the deposit invoice.`, notified: sent });
    }

    if (q.action === "message") {
      const m = cleanPortalMessage(q);
      if ("error" in m) throw fail(m.error);
      await mutateDesk(
        orgId,
        [
          {
            col: "leads",
            id: String(lead.id),
            set: { next: today },
            push: { field: "log", item: { text: `Message from the client portal (${m.name}): ${m.text}`, web: true, portal: true } },
          },
        ],
        "Client portal: " + m.name.slice(0, 40),
        PORTAL
      );
      const host = await hostFor(orgId, lead);
      const sent = await notify(host, `Message from ${client}`, `${m.name} wrote on the ${client} client portal:\n\n${m.text}\n\nIt is saved on the client's page.\n${link}`);
      return json({ ok: true, message: `Sent. Thank you, ${m.name.split(" ")[0]}: we will reply soon.`, notified: sent });
    }

    throw fail("Unknown action");
  } catch (err) {
    const e = err as Error & { status?: number };
    if (!e.status) console.error("[Portal] Client action failed:", err);
    return json({ error: e.status ? e.message : "Something went wrong. Please call or email us instead." }, e.status || 500);
  }
}
