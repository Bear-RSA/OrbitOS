import { randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { cloudinary } from "@/lib/cloudinary";
import { adminDb } from "@/lib/firebase/admin";
import { getServerSession } from "@/lib/auth/session";
import { resolveChatImageLimit } from "@/lib/auth/permissions";
import {
  canPostToConversation,
  conversationFacts,
  type ConversationDocFacts,
} from "@/lib/messages/access";
import { chatImageAllowance, readChatImageUsage } from "@/lib/messages/image-ceiling";
import { admitChatFile, chatFileFolder, fileExtension } from "@/lib/messages/chat-files";
import { conversationIdSchema } from "@/lib/validations/messages";

/* ------------------------------------------------------------------ */
/*  Chat document upload signature                                     */
/*                                                                     */
/*  The image signer's twin, with two differences that are the point.  */
/*                                                                     */
/*  The asset is `authenticated`: Cloudinary refuses to serve it to a  */
/*  request this server did not sign, so a document leaves only        */
/*  through `getChatFileUrlAction` and its read check. See             */
/*  `lib/messages/chat-files`.                                         */
/*                                                                     */
/*  And it is `raw`, the one resource type that takes any format       */
/*  without trying to render it — which also means nothing about the   */
/*  file is executed or transformed on the way in.                     */
/*                                                                     */
/*  The public_id is chosen here, extension included, from a name the  */
/*  allowlist accepted — so the id the browser echoes back can be      */
/*  checked against the folder AND the kind of file it was signed for. */
/* ------------------------------------------------------------------ */

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const userSnap = await adminDb.collection("users").doc(session.uid).get();
    if (!userSnap.exists) {
      return NextResponse.json({ error: "User not found." }, { status: 403 });
    }
    const user = userSnap.data()!;
    const orgId = user.orgId as string | undefined;
    if (!orgId) {
      return NextResponse.json({ error: "You do not belong to a workspace." }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const parsedId = conversationIdSchema.safeParse(body?.conversationId);
    if (!parsedId.success) {
      return NextResponse.json({ error: "Invalid conversation." }, { status: 400 });
    }
    const conversationId = parsedId.data;
    const size = Number(body?.size);
    const name = typeof body?.name === "string" ? body.name : "";

    /* ── May this person post here at all? ── */
    const conversationSnap = await adminDb.collection("conversations").doc(conversationId).get();
    if (!conversationSnap.exists) {
      return NextResponse.json({ error: "That conversation no longer exists." }, { status: 404 });
    }
    const decision = canPostToConversation(
      conversationFacts(conversationSnap.data() as ConversationDocFacts, {
        uid: session.uid,
        orgId,
        role: (user.role as string) || "MEMBER",
        departmentId: typeof user.departmentId === "string" ? user.departmentId : null,
      })
    );
    if (!decision.allowed) {
      return NextResponse.json({ error: decision.message }, { status: 403 });
    }

    /* ── Room check — a courtesy; `sendFileMessageAction` decides. ── */
    const orgSnap = await adminDb.collection("organizations").doc(orgId).get();
    const usage = readChatImageUsage(orgSnap.data());
    const admission = admitChatFile({
      name,
      size,
      usedUploads: usage.images,
      maxUploads: chatImageAllowance(await resolveChatImageLimit(orgId)),
      usedBytes: usage.bytes,
    });
    if (!admission.allowed) {
      return NextResponse.json({ error: admission.error }, { status: 413 });
    }

    /* ── Signature ── */
    const timestamp = Math.round(Date.now() / 1000);
    const publicId = `${chatFileFolder(orgId, conversationId)}/${randomBytes(12).toString(
      "base64url"
    )}.${fileExtension(name)}`;
    const deliveryType = "authenticated";

    const signature = cloudinary.utils.api_sign_request(
      { timestamp, public_id: publicId, type: deliveryType },
      process.env.CLOUDINARY_API_SECRET!
    );

    return NextResponse.json({
      timestamp,
      signature,
      apiKey: process.env.CLOUDINARY_API_KEY,
      cloudName: process.env.CLOUDINARY_CLOUD_NAME,
      publicId,
      type: deliveryType,
    });
  } catch (error) {
    console.error("[Messages] Error generating file upload signature:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
