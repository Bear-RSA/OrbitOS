import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const saveInbound = vi.fn(async () => 1);
const saveStatuses = vi.fn(async () => undefined);
vi.mock("@/lib/desk/whatsapp-store", () => ({ saveInbound, saveStatuses }));
vi.mock("@/lib/desk/access-client", () => ({ deskOrgId: () => "org1" }));

const { GET, POST } = await import("./route");

const ENV = { WHATSAPP_VERIFY_TOKEN: "verify-me", WHATSAPP_APP_SECRET: "app-secret", WHATSAPP_PHONE_NUMBER_ID: "111" };

const body = JSON.stringify({
  object: "whatsapp_business_account",
  entry: [
    {
      changes: [
        {
          field: "messages",
          value: {
            metadata: { phone_number_id: "111" },
            contacts: [{ wa_id: "27821234567", profile: { name: "Thandi" } }],
            messages: [{ from: "27821234567", id: "wamid.1", timestamp: "1766000000", type: "text", text: { body: "Hello" } }],
          },
        },
      ],
    },
  ],
});
const sign = (raw: string, secret = "app-secret") => "sha256=" + createHmac("sha256", secret).update(raw).digest("hex");
const post = (raw: string, sig?: string) =>
  POST(new Request("http://x/api/whatsapp/webhook", { method: "POST", body: raw, headers: sig ? { "x-hub-signature-256": sig } : {} }));

beforeEach(() => {
  for (const [k, v] of Object.entries(ENV)) vi.stubEnv(k, v);
  saveInbound.mockClear();
  saveStatuses.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

describe("WhatsApp webhook", () => {
  it("answers Meta's verification with the challenge, only for our verify token", async () => {
    const ok = await GET(new Request("http://x/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=12345"));
    expect(ok.status).toBe(200);
    expect(await ok.text()).toBe("12345");
    const bad = await GET(new Request("http://x/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=12345"));
    expect(bad.status).toBe(403);
  });

  it("saves a signed delivery", async () => {
    const res = await post(body, sign(body));
    expect(res.status).toBe(200);
    expect(saveInbound).toHaveBeenCalledWith("org1", [expect.objectContaining({ waId: "27821234567", name: "Thandi", text: "Hello" })]);
    expect(saveStatuses).toHaveBeenCalledWith("org1", []);
  });

  it("refuses an unsigned or wrongly signed delivery, and saves nothing", async () => {
    expect((await post(body)).status).toBe(401);
    expect((await post(body, sign(body, "someone-else"))).status).toBe(401);
    expect(saveInbound).not.toHaveBeenCalled();
  });

  it("says it is not set up when the secret is missing", async () => {
    vi.stubEnv("WHATSAPP_APP_SECRET", "");
    expect((await post(body, sign(body))).status).toBe(503);
    vi.stubEnv("WHATSAPP_VERIFY_TOKEN", "");
    expect((await GET(new Request("http://x/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=&hub.challenge=1"))).status).toBe(503);
  });

  it("asks Meta to try again when saving fails", async () => {
    saveInbound.mockRejectedValueOnce(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect((await post(body, sign(body))).status).toBe(500);
  });
});
