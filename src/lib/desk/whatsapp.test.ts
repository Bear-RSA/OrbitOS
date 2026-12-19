import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  checkSignature,
  describeMessage,
  explainGraphError,
  msgKey,
  parseWebhook,
  readWaConfig,
  sameToken,
  statusMovesOn,
  templateMessage,
  textMessage,
  waNumber,
  waSetup,
  windowOpen,
  WA_WINDOW_MS,
} from "./whatsapp";

const hook = (value: Record<string, unknown>, phoneId = "111") => ({
  object: "whatsapp_business_account",
  entry: [{ id: "waba", changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { phone_number_id: phoneId }, ...value } }] }],
});

describe("whatsapp config", () => {
  it("reports what is missing, and defaults the version and template", () => {
    const empty = readWaConfig({});
    expect(empty.version).toBe("v23.0");
    expect(empty.template).toBe("hello_world");
    expect(waSetup(empty)).toMatchObject({ sending: false, receiving: false, missing: ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_VERIFY_TOKEN", "WHATSAPP_APP_SECRET"] });

    const half = readWaConfig({ WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_NUMBER_ID: "111", WHATSAPP_API_VERSION: "bad" });
    expect(half.version).toBe("v23.0");
    expect(waSetup(half)).toMatchObject({ sending: true, receiving: false, missing: ["WHATSAPP_VERIFY_TOKEN", "WHATSAPP_APP_SECRET"] });
    expect(readWaConfig({ WHATSAPP_API_VERSION: "v24.0" }).version).toBe("v24.0");
  });

  it("names what is missing in plain words for a workspace that connects in Settings", () => {
    const cfg = { ...readWaConfig({}), verify: "made-for-it" };
    expect(waSetup(cfg, true).missing).toEqual(["access token", "app secret", "phone number"]);
    expect(waSetup({ ...cfg, token: "t", secret: "s", phoneId: "111" }, true)).toMatchObject({ sending: true, receiving: true, missing: [] });
  });

  it("compares verify tokens exactly", () => {
    expect(sameToken("abc", "abc")).toBe(true);
    expect(sameToken("abc", "abd")).toBe(false);
    expect(sameToken("", "")).toBe(false);
  });
});

describe("waNumber", () => {
  it("turns South African numbers into WhatsApp ids and refuses junk", () => {
    expect(waNumber("082 123 4567")).toBe("27821234567");
    expect(waNumber("+27 82 123 4567")).toBe("27821234567");
    expect(waNumber("0027821234567")).toBe("27821234567");
    expect(waNumber("821234567")).toBe("27821234567");
    expect(waNumber("+44 7700 900123")).toBe("447700900123");
    expect(waNumber("12345")).toBe("");
    expect(waNumber(undefined)).toBe("");
  });
});

describe("checkSignature", () => {
  it("accepts only the body Meta signed with our secret", () => {
    const raw = JSON.stringify({ hello: "world" });
    const sig = "sha256=" + createHmac("sha256", "s3cret").update(raw).digest("hex");
    expect(checkSignature(raw, sig, "s3cret")).toBe(true);
    expect(checkSignature(raw + " ", sig, "s3cret")).toBe(false);
    expect(checkSignature(raw, sig, "other")).toBe(false);
    expect(checkSignature(raw, null, "s3cret")).toBe(false);
    expect(checkSignature(raw, "sha256=abc", "s3cret")).toBe(false);
    expect(checkSignature(raw, sig, "")).toBe(false);
  });
});

describe("parseWebhook", () => {
  it("reads messages with the sender's name, and receipts with errors", () => {
    const out = parseWebhook(
      hook({
        contacts: [{ wa_id: "27821234567", profile: { name: "Thandi" } }],
        messages: [
          { from: "27821234567", id: "wamid.A/1=", timestamp: "1766000000", type: "text", text: { body: "Hi, is the site ready?" } },
          { from: "27821234567", id: "wamid.B", timestamp: "1766000100", type: "image", image: { id: "m1", mime_type: "image/jpeg", caption: "Our logo" } },
        ],
        statuses: [
          { id: "wamid.C", status: "read", timestamp: "1766000200", recipient_id: "27821234567" },
          { id: "wamid.D", status: "failed", timestamp: "1766000300", recipient_id: "27821234567", errors: [{ code: 131047, title: "Re-engagement message", error_data: { details: "More than 24 hours" } }] },
          { id: "wamid.E", status: "weird", timestamp: "1", recipient_id: "27821234567" },
        ],
      }),
      "111"
    );
    expect(out.messages).toEqual([
      { waId: "27821234567", name: "Thandi", id: "wamid.A/1=", at: 1766000000000, type: "text", text: "Hi, is the site ready?", media: null, via: "111" },
      { waId: "27821234567", name: "Thandi", id: "wamid.B", at: 1766000100000, type: "image", text: "[Photo] Our logo", media: { id: "m1", kind: "image", mime: "image/jpeg" }, via: "111" },
    ]);
    expect(out.statuses).toEqual([
      { id: "wamid.C", waId: "27821234567", status: "read", at: 1766000200000, error: "" },
      { id: "wamid.D", waId: "27821234567", status: "failed", at: 1766000300000, error: "More than 24 hours" },
    ]);
  });

  it("ignores other numbers, other objects and other fields", () => {
    const msg = { messages: [{ from: "27821234567", id: "x", timestamp: "1", type: "text", text: { body: "hi" } }] };
    expect(parseWebhook(hook(msg, "999"), "111").messages).toHaveLength(0);
    expect(parseWebhook({ ...hook(msg), object: "page" }, "111").messages).toHaveLength(0);
    expect(parseWebhook({ object: "whatsapp_business_account", entry: [{ changes: [{ field: "account_update", value: msg }] }] }, "111").messages).toHaveLength(0);
    expect(parseWebhook(null, "111")).toEqual({ messages: [], statuses: [] });
  });

  it("takes changes for any of a workspace's numbers, and records which one each came in on", () => {
    const msg = (id: string) => ({ messages: [{ from: "27821234567", id, timestamp: "1", type: "text", text: { body: "hi" } }] });
    const body = {
      object: "whatsapp_business_account",
      entry: [
        { changes: [hook(msg("a"), "111").entry[0].changes[0], hook(msg("b"), "222").entry[0].changes[0]] },
        { changes: [hook(msg("c"), "333").entry[0].changes[0]] },
      ],
    };
    const out = parseWebhook(body, ["111", "222"]);
    expect(out.messages.map((m) => [m.id, m.via])).toEqual([
      ["a", "111"],
      ["b", "222"],
    ]);
    expect(parseWebhook(body, new Set(["333"])).messages.map((m) => m.via)).toEqual(["333"]);
    expect(parseWebhook(body, []).messages).toHaveLength(3);
  });
});

describe("describeMessage", () => {
  it("gives every message type words to show", () => {
    expect(describeMessage({ type: "document", document: { id: "d", filename: "brief.pdf" } }).text).toBe("[Document: brief.pdf]");
    expect(describeMessage({ type: "audio", audio: { id: "a" } }).text).toBe("[Voice note]");
    expect(describeMessage({ type: "location", location: { name: "Office", latitude: -29.8, longitude: 31 } }).text).toBe("[Location] Office (-29.8, 31)");
    expect(describeMessage({ type: "interactive", interactive: { button_reply: { title: "Yes please" } } }).text).toBe("Yes please");
    expect(describeMessage({ type: "button", button: { text: "Call me" } }).text).toBe("Call me");
    expect(describeMessage({ type: "reaction", reaction: { emoji: "👍" } }).text).toBe("Reacted 👍");
    expect(describeMessage({ type: "unsupported" }).text).toMatch(/cannot show/);
  });
});

describe("the 24-hour window, receipts and payloads", () => {
  it("is open only within 24 hours of their last message", () => {
    const now = 1_800_000_000_000;
    expect(windowOpen(now - 1000, now)).toBe(true);
    expect(windowOpen(now - WA_WINDOW_MS - 1, now)).toBe(false);
    expect(windowOpen(0, now)).toBe(false);
    expect(windowOpen(undefined, now)).toBe(false);
  });

  it("moves receipts forward only", () => {
    expect(statusMovesOn("sent", "delivered")).toBe(true);
    expect(statusMovesOn("read", "delivered")).toBe(false);
    expect(statusMovesOn("read", "failed")).toBe(true);
    expect(statusMovesOn(undefined, "sent")).toBe(true);
  });

  it("builds Meta's payloads and hashes ids safely for Firestore", () => {
    expect(textMessage("27821234567", "Hello")).toEqual({ messaging_product: "whatsapp", recipient_type: "individual", to: "27821234567", type: "text", text: { preview_url: true, body: "Hello" } });
    expect(templateMessage("27821234567", "hello_world", "en_US").template).toEqual({ name: "hello_world", language: { code: "en_US" } });
    expect(templateMessage("1", "t", "en", ["Thandi"]).template.components).toEqual([{ type: "body", parameters: [{ type: "text", text: "Thandi" }] }]);
    expect(msgKey("wamid.A/1=")).toMatch(/^[0-9a-f]{40}$/);
    expect(msgKey("a")).not.toBe(msgKey("b"));
  });

  it("explains Meta's errors in plain words", () => {
    expect(explainGraphError(401, { error: { code: 190 } })).toMatch(/token.*Settings, Integrations/);
    expect(explainGraphError(400, { error: { code: 132001 } })).toMatch(/Settings, Integrations/);
    expect(explainGraphError(400, { error: { code: 132001 } })).not.toMatch(/WHATSAPP_/);
    expect(explainGraphError(400, { error: { code: 131047 } })).toMatch(/24 hours/);
    expect(explainGraphError(400, { error: { code: 1, message: "Odd" } })).toBe("WhatsApp refused it: Odd");
    expect(explainGraphError(500, null)).toBe("WhatsApp refused it (500).");
  });
});
