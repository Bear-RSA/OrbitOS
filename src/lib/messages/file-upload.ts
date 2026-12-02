import { sendFileMessageAction } from "@/app/actions/messages";
import { ImageSendError } from "@/lib/messages/image-upload";
import { HARD_MAX_FILE_BYTES, isChatFileName } from "@/lib/messages/chat-files";
import { MB } from "@/lib/messages/image-ceiling";

/* ------------------------------------------------------------------ */
/*  Sending a document                                                 */
/*                                                                     */
/*  Sign, upload straight to Cloudinary, record — the same three steps */
/*  a picture takes, against the document signer. The bytes never pass */
/*  through our server. See `lib/messages/chat-files` for why the      */
/*  stored asset is private.                                           */
/* ------------------------------------------------------------------ */

/** Refused before anything is uploaded, with a sentence, or null when fine. */
export function fileRefusal(file: File): string | null {
  if (!isChatFileName(file.name)) {
    return "That kind of file can't be sent here. PDFs, Office documents, text and ZIP files can.";
  }
  if (file.size <= 0) return "That file is empty.";
  if (file.size > HARD_MAX_FILE_BYTES) {
    return `Files are capped at ${HARD_MAX_FILE_BYTES / MB} MB. Put anything larger in the Vault or on the project.`;
  }
  return null;
}

export async function sendFileMessage(
  conversationId: string,
  file: File,
  text: string,
  asCompany = false,
  replyToId: string | null = null,
  mentions: string[] = []
): Promise<void> {
  /* ── 1. A signature for this conversation and this kind of file ── */
  const signResponse = await fetch("/api/messages/sign-file", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ conversationId, size: file.size, name: file.name }),
  });
  const signed = await signResponse.json().catch(() => ({}));
  if (!signResponse.ok) {
    throw new ImageSendError(signed?.error ?? "Could not prepare that file.");
  }

  /* ── 2. The bytes, straight to Cloudinary, every signed param echoed ── */
  const form = new FormData();
  form.append("file", file);
  form.append("api_key", signed.apiKey);
  form.append("timestamp", String(signed.timestamp));
  form.append("signature", signed.signature);
  form.append("public_id", signed.publicId);
  form.append("type", signed.type);

  const upload = await fetch(`https://api.cloudinary.com/v1_1/${signed.cloudName}/raw/upload`, {
    method: "POST",
    body: form,
  });
  const uploaded = await upload.json().catch(() => ({}));
  if (!upload.ok) {
    console.error("[FileUpload] Cloudinary refused:", uploaded);
    throw new ImageSendError("That file did not upload. Try again.");
  }

  /* ── 3. The message ── */
  const result = await sendFileMessageAction({
    conversationId,
    publicId: signed.publicId,
    name: file.name,
    bytes: Number(uploaded.bytes) || file.size,
    text,
    asCompany,
    replyToId,
    mentions,
  });
  if (!result.success) throw new ImageSendError(result.error);
}
