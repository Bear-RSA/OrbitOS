import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/* ------------------------------------------------------------------ */
/*  Encrypting mailbox passwords at rest                               */
/*                                                                     */
/*  Sending from someone's Zoho mailbox needs their app password back, */
/*  so it is encrypted (AES-256-GCM), not hashed. It is opened only on */
/*  the server, at the moment of sending, and never sent to a page.    */
/*                                                                     */
/*  The key is derived from CALENDAR_FEED_SECRET with its own label,   */
/*  as rsvp-token and chat-ticket do. If that secret ever changes, the */
/*  passwords cannot be opened and people connect their mailbox again. */
/*                                                                     */
/*  Other secrets, such as a payout provider's keys, pass a purpose   */
/*  of their own, so each kind is sealed under its own key.            */
/* ------------------------------------------------------------------ */

function key(purpose: string): Buffer {
  const value = process.env.CALENDAR_FEED_SECRET;
  if (!value || value.length < 32) {
    throw new Error("CALENDAR_FEED_SECRET is missing or too short — set a random 32+ character value.");
  }
  return createHash("sha256").update(`${purpose}:${value}`).digest();
}

export function seal(text: string, purpose = "desk-mail"): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(purpose), iv);
  const body = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), body.toString("base64")].join(".");
}

/** The sealed text, or "" when it is missing, altered, or from another key. */
export function unseal(box: unknown, purpose = "desk-mail"): string {
  if (typeof box !== "string" || !box) return "";
  try {
    const [version, iv, tag, body] = box.split(".");
    if (version !== "v1") return "";
    const d = createDecipheriv("aes-256-gcm", key(purpose), Buffer.from(iv, "base64"), { authTagLength: 16 });
    d.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([d.update(Buffer.from(body, "base64")), d.final()]).toString("utf8");
  } catch {
    return "";
  }
}
