import { MB } from "@/lib/messages/image-ceiling";

/* ------------------------------------------------------------------ */
/*  Documents in chat                                                  */
/*                                                                     */
/*  A PDF, a spreadsheet, a deck — dropped into a thread the way a     */
/*  screenshot is, but stored the way the Vault stores things.         */
/*                                                                     */
/*  Pictures are public assets with unguessable ids: what is in a      */
/*  screenshot is usually what is already on everyone's screen. A      */
/*  document is more often a contract, an invoice or a payroll sheet,  */
/*  so it is uploaded as Cloudinary `authenticated` and never stored   */
/*  with a URL. Each download goes back through the server, which      */
/*  checks the person may read the thread before minting a link that  */
/*  expires in minutes — the same footing `getVaultDownloadUrlAction`  */
/*  stands on.                                                         */
/*                                                                     */
/*  Uploads share one monthly allowance with pictures: it is one       */
/*  number for the workspace to reason about, "things sent in chat",   */
/*  and the plan already names it.                                     */
/* ------------------------------------------------------------------ */

/** Largest document one message may carry. */
export const HARD_MAX_FILE_BYTES = 25 * MB;

/**
 * Bytes a workspace may send in chat in one month, pictures included.
 * A cost ceiling, independent of plan: the allowance counts uploads, and
 * a few thousand 25 MB documents is a storage bill nobody chose.
 */
export const HARD_MAX_CHAT_BYTES_PER_MONTH = 5 * 1024 * MB;

export type FileFamily = "pdf" | "doc" | "sheet" | "slides" | "text" | "archive";

/**
 * What may be sent, by extension. An allowlist, because a chat is where
 * a colleague clicks without thinking: an `.exe` or an `.html` named
 * like an invoice is how a workspace gets phished from the inside.
 */
export const CHAT_FILE_TYPES: Record<string, { family: FileFamily; label: string }> = {
  pdf: { family: "pdf", label: "PDF" },
  doc: { family: "doc", label: "Word" },
  docx: { family: "doc", label: "Word" },
  odt: { family: "doc", label: "Document" },
  rtf: { family: "doc", label: "Document" },
  xls: { family: "sheet", label: "Excel" },
  xlsx: { family: "sheet", label: "Excel" },
  ods: { family: "sheet", label: "Spreadsheet" },
  csv: { family: "sheet", label: "CSV" },
  ppt: { family: "slides", label: "PowerPoint" },
  pptx: { family: "slides", label: "PowerPoint" },
  odp: { family: "slides", label: "Slides" },
  key: { family: "slides", label: "Keynote" },
  txt: { family: "text", label: "Text" },
  md: { family: "text", label: "Markdown" },
  zip: { family: "archive", label: "ZIP" },
};

export const CHAT_FILE_ACCEPT = Object.keys(CHAT_FILE_TYPES)
  .map((ext) => `.${ext}`)
  .join(",");

export const MAX_FILE_NAME_LENGTH = 120;

const CHAT_FILE_ROOT = "chatfiles";

/** The extension, lower-cased, or "" when there is none. */
export function fileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) return "";
  return name.slice(dot + 1).toLowerCase();
}

export function isChatFileName(name: unknown): name is string {
  return typeof name === "string" && fileExtension(name) in CHAT_FILE_TYPES;
}

/**
 * A file name fit to show: no path, no control characters, bounded,
 * and keeping its extension when it has to be shortened.
 */
export function cleanFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? "";
  // eslint-disable-next-line no-control-regex
  const flat = base.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
  if (flat.length <= MAX_FILE_NAME_LENGTH) return flat || "file";
  const ext = fileExtension(flat);
  const keep = MAX_FILE_NAME_LENGTH - (ext ? ext.length + 2 : 1);
  return ext ? `${flat.slice(0, keep)}….${ext}` : `${flat.slice(0, keep)}…`;
}

export function chatFileFolder(orgId: string, conversationId: string): string {
  return `${CHAT_FILE_ROOT}/${orgId}/${conversationId}`;
}

/**
 * Whether `value` is an id this server would have signed for a document
 * in this thread: inside the thread's folder, a random stem, and an
 * extension on the allowlist that matches the name it is sent under.
 */
export function isChatFilePublicId(
  value: unknown,
  orgId: string,
  conversationId: string,
  name: string
): value is string {
  if (typeof value !== "string") return false;
  const prefix = `${chatFileFolder(orgId, conversationId)}/`;
  if (!value.startsWith(prefix)) return false;
  const match = /^([A-Za-z0-9_-]{8,64})\.([a-z0-9]{1,8})$/.exec(value.slice(prefix.length));
  if (!match) return false;
  return match[2] in CHAT_FILE_TYPES && match[2] === fileExtension(name);
}

export interface ChatFileAdmission {
  allowed: boolean;
  error?: string;
}

/**
 * Whether one more document may be sent. Same order as `admitChatImage`:
 * the file itself, then the plan, then this month's room.
 */
export function admitChatFile(params: {
  name: string;
  size: number;
  usedUploads: number;
  maxUploads: number;
  usedBytes: number;
}): ChatFileAdmission {
  const { name, size, usedUploads, maxUploads, usedBytes } = params;

  if (!isChatFileName(name)) {
    return {
      allowed: false,
      error: "That kind of file can't be sent here. PDFs, Office documents, text and ZIP files can.",
    };
  }
  if (!Number.isFinite(size) || size <= 0) {
    return { allowed: false, error: "That file is empty." };
  }
  if (size > HARD_MAX_FILE_BYTES) {
    return {
      allowed: false,
      error: `Files are capped at ${HARD_MAX_FILE_BYTES / MB} MB. Put anything larger in the Vault or on the project.`,
    };
  }
  if (maxUploads <= 0) {
    return { allowed: false, error: "Sending files requires a paid plan." };
  }
  if (usedUploads >= maxUploads) {
    return {
      allowed: false,
      error: `This workspace has sent ${maxUploads} upload${
        maxUploads === 1 ? "" : "s"
      } in chat this month. The allowance resets next month, or move up a plan.`,
    };
  }
  if (usedBytes + size > HARD_MAX_CHAT_BYTES_PER_MONTH) {
    return {
      allowed: false,
      error: "This workspace has reached this month's storage for chat files. Use the Vault until it resets.",
    };
  }
  return { allowed: true };
}

/** "2.4 MB", "830 KB", "512 B". */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < MB) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / MB).toFixed(bytes < 10 * MB ? 1 : 0)} MB`;
}

/** How long a download link lives. Long enough to click, short enough to be useless forwarded. */
export const CHAT_FILE_LINK_SECONDS = 10 * 60;
