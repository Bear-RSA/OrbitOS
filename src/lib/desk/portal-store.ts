import { paperLookFrom, type PaperLook } from "./paper-look";
import { adminDb } from "@/lib/firebase/admin";
import { toDateKeyInZone } from "@/lib/utils/dates";
import { WORKSPACE_TIMEZONE } from "@/lib/utils/sast";
import { activeInvoiceProvider } from "@/lib/payments/config";
import { invoicePayUrl } from "@/lib/payments/invoice-pay";
import { DESK_ID, type DeskDoc } from "./ops";
import { newPortalToken, PORTAL_DAYS, PORTAL_TOKEN, portalKey, portalView, type PortalView } from "./portal";
import { seal, unseal } from "./seal";
import { readDeskCollections, readDeskLead } from "./store";
import { readWork } from "./work-store";
import { pipelineFromSettings, type Pipeline } from "./pipeline";
import { isDeskOrg } from "./access-client";
import { businessEmailsOf } from "./business-emails";

/* ------------------------------------------------------------------ */
/*  Client portal links (lib/desk/portal says what they show)          */
/*                                                                     */
/*  portalLinks/{sha256 of the token}                                  */
/*    { orgId, lead, sealed, by, createdAt, until, revoked, seenAt }   */
/*                                                                     */
/*  Top level, so a visitor's link finds its workspace in one read.    */
/*  No Firestore rule: only the server (Admin SDK) reaches it.         */
/* ------------------------------------------------------------------ */

const links = () => adminDb.collection("portalLinks");
const DAY = 864e5;

export const portalUrl = (token: string) => `${(process.env.NEXT_PUBLIC_APP_URL || "https://www.orbit-os.co.za").replace(/\/$/, "")}/portal/${token}`;

export interface PortalLink {
  url: string;
  by: string;
  createdAt: number;
  until: number;
  seenAt: number;
}

async function activeFor(orgId: string, lead: string) {
  const snap = await links().where("orgId", "==", orgId).where("lead", "==", lead).get();
  return snap.docs.filter((d) => d.data().revoked !== true);
}

/** The client's working link, or null when none was made, it was turned off, or it ran out. */
export async function portalLinkFor(orgId: string, lead: string): Promise<PortalLink | null> {
  const now = Date.now();
  const live = (await activeFor(orgId, lead))
    .map((d) => d.data())
    .filter((d) => Number(d.until) > now)
    .sort((a, b) => Number(b.createdAt) - Number(a.createdAt))[0];
  if (!live) return null;
  const token = unseal(live.sealed);
  if (!token) return null;
  return { url: portalUrl(token), by: String(live.by || ""), createdAt: Number(live.createdAt) || 0, until: Number(live.until) || 0, seenAt: Number(live.seenAt) || 0 };
}

/** Switches off every link the client has. */
export async function revokePortal(orgId: string, lead: string): Promise<number> {
  const docs = await activeFor(orgId, lead);
  if (docs.length) {
    const batch = adminDb.batch();
    docs.forEach((d) => batch.update(d.ref, { revoked: true, revokedAt: Date.now() }));
    await batch.commit();
  }
  return docs.length;
}

/** A new link for the client. Any older one stops working. */
export async function makePortalLink(orgId: string, lead: string, by: string): Promise<PortalLink> {
  await revokePortal(orgId, lead);
  const token = newPortalToken();
  const createdAt = Date.now();
  const until = createdAt + PORTAL_DAYS * DAY;
  await links().doc(portalKey(token)).set({ orgId, lead, sealed: seal(token), by, createdAt, until, revoked: false, seenAt: 0 });
  return { url: portalUrl(token), by, createdAt, until, seenAt: 0 };
}

/** The workspace and client a visitor's link opens, or null for a wrong, old or switched-off link. */
export async function openPortal(token: string): Promise<{ orgId: string; lead: DeskDoc; key: string } | null> {
  if (!PORTAL_TOKEN.test(token)) return null;
  const key = portalKey(token);
  const snap = await links().doc(key).get();
  const d = snap.data();
  if (!d || d.revoked === true || Number(d.until) <= Date.now()) return null;
  if (typeof d.orgId !== "string" || !/^[\w-]{1,128}$/.test(d.orgId) || !DESK_ID.test(String(d.lead))) return null;
  const lead = await readDeskLead(d.orgId, d.lead);
  if (!lead) return null;
  if (Date.now() - (Number(d.seenAt) || 0) > 3600e3) {
    await snap.ref.update({ seenAt: Date.now() }).catch(() => undefined);
  }
  return { orgId: d.orgId, lead: { ...lead, id: d.lead }, key };
}

export const portalToday = () => toDateKeyInZone(new Date(), WORKSPACE_TIMEZONE);

/** Everything the portal shows for the client. */
export async function readPortal(orgId: string, lead: DeskDoc): Promise<{ view: PortalView; invoices: DeskDoc[]; company: unknown; pipe: Pipeline; look: PaperLook; accounts: string }> {
  const today = portalToday();
  const { proposals, invoices, settings } = await readDeskCollections(orgId, ["proposals", "invoices", "settings"]);
  const invoicing = settings.find((s) => s.id === "invoicing") ?? {};
  // The portal is about invoices and payments: it shows the workspace's accounts address.
  const { accounts } = businessEmailsOf(settings, isDeskOrg(orgId));
  const company = accounts ? { ...invoicing, email: accounts } : invoicing;
  const pipe = pipelineFromSettings(settings, isDeskOrg(orgId));
  const projectId = typeof lead.project === "string" && DESK_ID.test(lead.project) ? lead.project : "";
  const work = projectId ? ((await readWork(orgId, [projectId], today))[projectId] ?? null) : null;
  const online = await activeInvoiceProvider(orgId).catch(() => null);
  const payUrl = online ? (invoiceId: string) => invoicePayUrl(orgId, invoiceId) : undefined;
  return { view: portalView({ lead, proposals, invoices, company, work, today, payUrl, pipe }), invoices, company, pipe, look: paperLookFrom(settings, isDeskOrg(orgId)), accounts };
}
