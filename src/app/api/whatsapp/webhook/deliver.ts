import { NextResponse } from "next/server";
import { checkSignature, parseWebhook, sameToken } from "@/lib/desk/whatsapp";
import { saveInbound, saveStatuses } from "@/lib/desk/whatsapp-store";

/* ------------------------------------------------------------------ */
/*  What both WhatsApp webhooks do (MiraiStack's env-based one at      */
/*  /api/whatsapp/webhook, and each workspace's at                     */
/*  /api/whatsapp/webhook/<orgId>): Meta's handshake, and saving a     */
/*  signed delivery for the numbers that workspace connected.          */
/* ------------------------------------------------------------------ */

export const plain = (text: string, status = 200) =>
  new NextResponse(text, { status, headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });

/** Meta's one-time check: it sends our verify token and expects hub.challenge back. */
export function handshake(req: Request, verify: string, notSetUp: string): NextResponse {
  const q = new URL(req.url).searchParams;
  const challenge = q.get("hub.challenge") || "";
  if (!verify) return plain(notSetUp, 503);
  if (q.get("hub.mode") === "subscribe" && sameToken(q.get("hub.verify_token") || "", verify) && /^[\w-]{1,200}$/.test(challenge)) {
    return plain(challenge);
  }
  return plain("Forbidden", 403);
}

/** Saves a delivery Meta signed with `secret`, keeping only changes for `phoneIds`. */
export async function receive(req: Request, to: { orgId: string; secret: string; phoneIds: string[] }): Promise<NextResponse> {
  const raw = await req.text();
  if (!checkSignature(raw, req.headers.get("x-hub-signature-256"), to.secret)) return plain("Bad signature", 401);

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return plain("Bad body", 400);
  }

  const { messages, statuses } = parseWebhook(body, to.phoneIds);
  try {
    await saveInbound(to.orgId, messages);
    await saveStatuses(to.orgId, statuses);
  } catch (err) {
    // A 500 makes Meta try again later, which is what we want when storage failed.
    console.error("[WhatsApp] Could not save a webhook delivery:", err);
    return plain("Could not save", 500);
  }
  return plain("ok");
}
