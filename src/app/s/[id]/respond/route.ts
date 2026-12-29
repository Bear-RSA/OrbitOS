import { NextResponse } from "next/server";
import { deskOrgId } from "@/lib/desk/access-client";
import { DESK_ID, type DeskOp } from "@/lib/desk/ops";
import { acceptedQuote, corsFor, DAY, hostFor, ics, notify, slots, txt, TZ } from "@/lib/desk/respond";
import { pipelineFromSettings, pipeTools } from "@/lib/desk/pipeline";
import { mutateDesk, readDeskCollections, readDeskLead, readLatestProposal } from "@/lib/desk/store";

/* ------------------------------------------------------------------ */
/*  /s/<lead id>/respond — the buttons under the quote on a concept    */
/*  website's review tab. Public, like the page itself (listed in      */
/*  `lib/auth/public-routes`): it only ever changes the one lead the   */
/*  page belongs to, and only leads the desk generated a site for.     */
/*                                                                     */
/*  GET                                     free callback slots, host  */
/*  POST {action: "accept", name, agree, extras}  "Quote accepted",   */
/*       with the optional extras ticked under the price and totals    */
/*                                          latest proposal Accepted   */
/*  POST {action: "feedback", name, contact, message}                  */
/*                                          a note on the lead         */
/*  POST {action: "callback", name, phone, slot, note}                 */
/*       an event in the desk calendar, stage "Call booked", and an    */
/*       invite emailed to the lead's owner (or an admin)              */
/*                                                                     */
/*  A premium concept site (integrations/mirai2027) is not served from */
/*  here but from its own host, the lead's `concept` link, and its     */
/*  quote is the `offer` saved on the lead. That one origin, and no    */
/*  other, may call this route from the browser.                       */
/* ------------------------------------------------------------------ */

export const maxDuration = 30;

/** The website acts for the prospect; the ops below are all it can make. */
const WEBSITE = { role: "admin" as const, user: null };

type Headers = Record<string, string>;
const json = (body: unknown, status = 200, cors: Headers = {}) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...cors } });
const fail = (message: string, status = 400) => Object.assign(new Error(message), { status });

async function load(id: string) {
  const orgId = deskOrgId();
  if (!orgId || !DESK_ID.test(id)) throw fail("Bad link");
  const lead = await readDeskLead(orgId, id);
  if (!lead || !(lead.gen || (lead.offer && lead.concept)) || lead.kind === "tender") throw fail("This page is no longer available", 404);
  const [host, { settings }] = await Promise.all([hostFor(orgId, lead), readDeskCollections(orgId, ["settings"])]);
  // The workspace's pipeline says which stage means "quote accepted", "replied" and "meeting booked".
  const T = pipeTools(pipelineFromSettings(settings, true));
  return { orgId, lead, host, T, first: txt(host.name, 40).split(" ")[0] };
}

function answer(err: unknown, cors: Headers = {}) {
  const e = err as Error & { status?: number };
  if (!e.status) console.error("[Desk] Website response failed:", err);
  return json({ error: e.status ? e.message : "Something went wrong. Please call us instead." }, e.status || 500, cors);
}

export async function OPTIONS(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const orgId = deskOrgId();
  const lead = orgId && DESK_ID.test(id) ? await readDeskLead(orgId, id).catch(() => null) : null;
  const cors = corsFor(req.headers.get("origin"), lead?.concept);
  return new NextResponse(null, {
    status: 204,
    headers: cors["Access-Control-Allow-Origin"]
      ? { ...cors, "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Allow-Headers": "content-type", "Access-Control-Max-Age": "600" }
      : {},
  });
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  let cors: Headers = {};
  try {
    const { id } = await params;
    const { orgId, lead, host, T, first } = await load(id);
    cors = corsFor(req.headers.get("origin"), lead.concept);
    const { events } = await readDeskCollections(orgId, ["events"]);
    return json({ host: first, slots: slots(events, host.name), accepted: T.reached(lead.stage, "accepted") }, 200, cors);
  } catch (err) {
    return answer(err, cors);
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  let cors: Headers = {};
  try {
    const { id } = await params;
    const { orgId, lead: l, host, T, first } = await load(id);
    cors = corsFor(req.headers.get("origin"), l.concept);
    let q: Record<string, unknown> = {};
    try {
      q = (await req.json()) as Record<string, unknown>;
    } catch {
      q = {};
    }
    if (txt(q.website, 10)) return json({ ok: true }, 200, cors); // bots fill the hidden field
    const log = Array.isArray(l.log) ? (l.log as Array<{ web?: boolean; t?: string }>) : [];
    if (log.filter((x) => x && x.web && Date.parse(String(x.t)) > Date.now() - DAY).length >= 8)
      throw fail("We have your messages. Please call us if it is urgent.", 429);

    const name = txt(q.name, 80);
    if (name.length < 2) throw fail("Please add your name");
    const by = "Website: " + name.slice(0, 40);
    const today = new Date(Date.now() + TZ).toISOString().slice(0, 10);
    const biz = String((l.gen as { d?: { name?: string } } | undefined)?.d?.name || l.name);
    const link = (process.env.NEXT_PUBLIC_APP_URL || "https://www.orbit-os.co.za") + "/desk";
    const stage = l.stage as string | undefined;

    if (q.action === "accept") {
      if (q.agree !== true) throw fail("Tick the box to accept the quote");
      const prop = await readLatestProposal(orgId, id);
      const propId = prop ? String(prop.id || "") : "";
      const quote = acceptedQuote(l, prop as Record<string, unknown> | null, q.extras);
      const ops: DeskOp[] = [
        {
          col: "leads",
          id,
          set: {
            ...(T.isWon(stage) || !T.stageFor("accepted") ? {} : { stage: T.stageFor("accepted") }),
            resp: "Interested",
            respAt: today,
            next: today,
            accepted: { name, at: new Date().toISOString(), proposal: propId, extras: quote.picked, once: quote.once, monthly: quote.monthly },
          },
          push: { field: "log", item: { text: `Quote accepted on the website by ${name}.${quote.text} Send the deposit invoice.`, web: true } },
        },
      ];
      if (propId && DESK_ID.test(propId)) ops.push({ col: "proposals", id: propId, set: { status: "Accepted" } });
      await mutateDesk(orgId, ops, by, WEBSITE);
      const sent = await notify(
        host,
        `Quote accepted: ${biz}`,
        `${name} accepted the quote for ${biz} on their concept website.${quote.text}\n\nNext: send the deposit invoice. The lead is now in ${T.isWon(stage) ? stage : (T.stageFor("accepted") ?? stage)}.\n${link}`
      );
      return json({
        ok: true,
        message: `Thank you, ${name.split(" ")[0]}. ${first} will be in touch today with the deposit invoice and the start date.`,
        notified: sent,
      }, 200, cors);
    }

    if (q.action === "feedback") {
      const message = txt(q.message, 2000);
      const contact = txt(q.contact, 120);
      if (message.length < 3) throw fail("Please write your feedback");
      const set: Record<string, unknown> = { next: today, ...(!l.resp || l.resp === "No response yet" ? { resp: "Responded", respAt: today } : {}) };
      if (T.before(stage, "replied") && T.stageFor("replied")) set.stage = T.stageFor("replied");
      await mutateDesk(
        orgId,
        [
          {
            col: "leads",
            id,
            set,
            push: {
              field: "log",
              item: { text: `Feedback from the website (${name}${contact ? ", " + contact : ""}): ${message}`, web: true, feedback: true },
            },
          },
        ],
        by,
        WEBSITE
      );
      const sent = await notify(
        host,
        `Feedback on the quote: ${biz}`,
        `${name}${contact ? " (" + contact + ")" : ""} sent feedback on the ${biz} quote:\n\n${message}\n\nIt is saved on the lead.\n${link}`
      );
      return json({
        ok: true,
        message: `Thank you, ${name.split(" ")[0]}. ${first} has your feedback and will reply${contact ? "" : " using the details we have for you"}.`,
        notified: sent,
      }, 200, cors);
    }

    if (q.action === "callback") {
      const phone = txt(q.phone, 30);
      const note = txt(q.note, 500);
      const slot = String(q.slot || "");
      if (phone.replace(/\D/g, "").length < 9) throw fail("Please add a phone number we can call");
      const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(slot);
      const { events } = await readDeskCollections(orgId, ["events"]);
      if (!m || !slots(events, host.name).some((d) => d.date === m[1] && d.times.includes(m[2])))
        throw fail("That time has just been taken. Please pick another.", 409);
      const [date, time] = [m[1], m[2]];
      const start = Date.parse(date + "T" + time + ":00Z") - TZ;
      const end = new Date(start + 30 * 60e3 + TZ).toISOString().slice(11, 16);
      const evId = ("cb-" + id).slice(0, 60) + "-" + Date.now().toString(36);
      const title = `Callback: ${name}, ${biz}`;
      const desc = `Call ${name} on ${phone} about the ${biz} quote.${note ? "\nThey wrote: " + note : ""}`;
      await mutateDesk(
        orgId,
        [
          {
            col: "events",
            id: evId,
            set: {
              title,
              brand: "MiraiStack",
              type: "Callback",
              role: "Hosting",
              date,
              time,
              endTime: end,
              repeat: "none",
              venue: "Phone: " + phone,
              link: "",
              status: "Going",
              people: host.name,
              host: host.name,
              lead: id,
              notes: desc,
            },
          },
          {
            col: "leads",
            id,
            set: {
              ...(T.before(stage, "meeting") && T.stageFor("meeting") ? { stage: T.stageFor("meeting") } : {}),
              resp: "Interested",
              respAt: today,
              next: date,
              callback: { date, time, name, phone, event: evId },
            },
            push: {
              field: "log",
              item: {
                text: `Callback booked on the website for ${date} at ${time} with ${host.name}: ${name}, ${phone}.${note ? " Note: " + note : ""}`,
                web: true,
              },
            },
          },
        ],
        by,
        WEBSITE
      );
      const invite = ics({
        uid: evId,
        start,
        title,
        desc,
        method: "REQUEST",
        organizer: host.sender?.user,
        attendee: host.email ? { name: host.name, email: host.email } : null,
      });
      const sent = await notify(
        host,
        `Callback booked: ${biz}, ${date} at ${time}`,
        `${desc}\n\nIt is in the desk calendar under Events, and the lead is now in Call booked.\n${link}`,
        invite
      );
      const mine = ics({
        uid: evId + "-guest",
        start,
        title: `Call from ${first} at MiraiStack`,
        desc: `${first} from MiraiStack will call you on ${phone} about your new website.`,
        method: "PUBLISH",
      });
      const when = new Date(start + TZ).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
      return json({ ok: true, message: `Booked. ${first} will call you on ${phone} on ${when} at ${time}.`, ics: mine, notified: sent }, 200, cors);
    }
    throw fail("Unknown action");
  } catch (err) {
    return answer(err, cors);
  }
}
