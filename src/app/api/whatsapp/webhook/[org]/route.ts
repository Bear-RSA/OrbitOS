import { readOrgWa } from "@/lib/desk/whatsapp-config";
import { handshake, plain, receive } from "../deliver";

/* ------------------------------------------------------------------ */
/*  /api/whatsapp/webhook/<orgId>: one workspace's WhatsApp webhook    */
/*                                                                     */
/*  The owner pastes this URL and the workspace's verify token into    */
/*  their Meta app (Settings, Integrations shows both).                */
/*                                                                     */
/*  GET   Meta's handshake, with that workspace's verify token.        */
/*  POST  messages and receipts, signed with that workspace's app      */
/*        secret, for the numbers it connected (and its plan allows).  */
/*        Anything else is refused or left out.                        */
/*                                                                     */
/*  Public, as API routes are: the signature is the credential.        */
/* ------------------------------------------------------------------ */

type Ctx = { params: Promise<{ org: string }> };

const ORG_ID = /^[\w-]{1,128}$/;

async function configFor(ctx: Ctx) {
  const { org } = await ctx.params;
  if (!ORG_ID.test(org)) return null;
  return { orgId: org, cfg: await readOrgWa(org, { receiving: true }) };
}

export async function GET(req: Request, ctx: Ctx) {
  const found = await configFor(ctx);
  if (!found) return plain("Not found", 404);
  return handshake(req, found.cfg.verify, "WhatsApp is not set up for this workspace: open Settings, Integrations first");
}

export async function POST(req: Request, ctx: Ctx) {
  const found = await configFor(ctx);
  if (!found) return plain("Not found", 404);
  const { orgId, cfg } = found;
  if (!cfg.secret || !cfg.numbers.length) return plain("WhatsApp is not set up for this workspace", 503);
  return receive(req, { orgId, secret: cfg.secret, phoneIds: cfg.numbers.map((n) => n.phoneId) });
}
