import { createHmac, timingSafeEqual } from "crypto";

/* ------------------------------------------------------------------ */
/*  Call chat tickets                                                  */
/*                                                                     */
/*  A guest in a scheduled meeting has no account, so nothing signs    */
/*  them in to Messages. The ticket is what lets them read and write   */
/*  that one meeting's chat, as the name the room already shows, until */
/*  their room pass runs out — and nothing else.                       */
/*                                                                     */
/*  Issued beside the room pass in `grantFor`, so whoever was let into */
/*  the room (an invited guest, or a walk-in somebody admitted) is     */
/*  exactly who can chat. The name rides in the ticket, not the        */
/*  request, so a guest cannot post as anybody else.                   */
/*                                                                     */
/*  Format: base64url(json).hmac                                       */
/* ------------------------------------------------------------------ */

export interface ChatTicket {
  roomId: string;
  /** The room identity: `w_…` for a walk-in, a guest id for an invitee. */
  identity: string;
  name: string;
  /** Unix millis. */
  exp: number;
}

/** Shares CALENDAR_FEED_SECRET, with its own domain prefix — see `rsvp-token`. */
function secret(): string {
  const value = process.env.CALENDAR_FEED_SECRET;
  if (!value || value.length < 32) {
    throw new Error("CALENDAR_FEED_SECRET is missing or too short — set a random 32+ character value.");
  }
  return value;
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(`callchat:${payload}`).digest("base64url");
}

export function signChatTicket(ticket: ChatTicket): string {
  const payload = Buffer.from(JSON.stringify(ticket), "utf8").toString("base64url");
  return `${payload}.${sign(payload)}`;
}

/** The ticket, if we issued it and it has not run out; otherwise null. */
export function verifyChatTicket(raw: unknown, now = Date.now()): ChatTicket | null {
  if (typeof raw !== "string" || raw.length > 2_000) return null;
  const [payload, mac, extra] = raw.split(".");
  if (!payload || !mac || extra !== undefined) return null;

  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;

  try {
    const t = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Partial<ChatTicket>;
    if (
      typeof t.roomId !== "string" ||
      typeof t.identity !== "string" ||
      typeof t.name !== "string" ||
      typeof t.exp !== "number"
    ) {
      return null;
    }
    /* Identities become map keys on the conversation; a dot would be
       read as a nested path. Ours never carry one. */
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(t.identity)) return null;
    if (t.exp < now) return null;
    return { roomId: t.roomId, identity: t.identity, name: t.name, exp: t.exp };
  } catch {
    return null;
  }
}
