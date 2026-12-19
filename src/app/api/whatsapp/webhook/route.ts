import { deskOrgId } from "@/lib/desk/access-client";
import { readWaConfig } from "@/lib/desk/whatsapp";
import { handshake, plain, receive } from "./deliver";

/* ------------------------------------------------------------------ */
/*  /api/whatsapp/webhook: MiraiStack's original WhatsApp webhook      */
/*                                                                     */
/*  Runs on the server's WHATSAPP_* values and saves into the home     */
/*  workspace, as before. Every other workspace connects its own Meta  */
/*  app in Settings and uses /api/whatsapp/webhook/<orgId>.            */
/*                                                                     */
/*  GET   Meta's one-time check when the webhook is added in the app's */
/*        WhatsApp settings: it sends WHATSAPP_VERIFY_TOKEN back and   */
/*        expects hub.challenge in return.                             */
/*  POST  incoming messages and delivery receipts. Each delivery is    */
/*        signed with the app secret; anything unsigned or signed      */
/*        with another secret is refused.                              */
/*                                                                     */
/*  Public, as API routes are: the signature is the credential.        */
/* ------------------------------------------------------------------ */

export async function GET(req: Request) {
  return handshake(req, readWaConfig().verify, "WhatsApp is not set up: WHATSAPP_VERIFY_TOKEN is missing");
}

export async function POST(req: Request) {
  const cfg = readWaConfig();
  const orgId = deskOrgId();
  if (!cfg.secret || !cfg.phoneId || !orgId) return plain("WhatsApp is not set up", 503);
  return receive(req, { orgId, secret: cfg.secret, phoneIds: [cfg.phoneId] });
}
