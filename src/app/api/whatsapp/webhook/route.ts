import { NextResponse } from "next/server";
import { deskOrgId } from "@/lib/desk/access-client";
import { checkSignature, parseWebhook, readWaConfig } from "@/lib/desk/whatsapp";
import { saveInbound, saveStatuses } from "@/lib/desk/whatsapp-store";

/* ------------------------------------------------------------------ */
/*  /api/whatsapp/webhook: where Meta delivers WhatsApp messages       */
/*                                                                     */
/*  GET   Meta's one-time check when the webhook is added in the app's */
/*        WhatsApp settings: it sends WHATSAPP_VERIFY_TOKEN back and   */
/*        expects hub.challenge in return.                             */
/*  POST  incoming messages and delivery receipts. Each delivery is    */
/*        signed with the app secret; anything unsigned or signed      */
/*        with another secret is refused.                              */
/*                                                                     */
/*  Messages land in the sales desk's workspace (the desk is one       */
/*  workspace's for now). Public, as API routes are: the signature is  */
/*  the credential.                                                    */
/* ------------------------------------------------------------------ */

const plain = (text: string, status = 200) => new NextResponse(text, { status, headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });

export async function GET(req: Request) {
  const cfg = readWaConfig();
  const q = new URL(req.url).searchParams;
  const challenge = q.get("hub.challenge") || "";
  if (!cfg.verify) return plain("WhatsApp is not set up: WHATSAPP_VERIFY_TOKEN is missing", 503);
  if (q.get("hub.mode") === "subscribe" && q.get("hub.verify_token") === cfg.verify && /^[\w-]{1,200}$/.test(challenge)) {
    return plain(challenge);
  }
  return plain("Forbidden", 403);
}

export async function POST(req: Request) {
  const cfg = readWaConfig();
  const orgId = deskOrgId();
  if (!cfg.secret || !cfg.phoneId || !orgId) return plain("WhatsApp is not set up", 503);

  const raw = await req.text();
  if (!checkSignature(raw, req.headers.get("x-hub-signature-256"), cfg.secret)) return plain("Bad signature", 401);

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return plain("Bad body", 400);
  }

  const { messages, statuses } = parseWebhook(body, cfg.phoneId);
  try {
    await saveInbound(orgId, messages);
    await saveStatuses(orgId, statuses);
  } catch (err) {
    // A 500 makes Meta try again later, which is what we want when storage failed.
    console.error("[WhatsApp] Could not save a webhook delivery:", err);
    return plain("Could not save", 500);
  }
  return plain("ok");
}
