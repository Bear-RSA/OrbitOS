import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const saveInbound = vi.fn(async () => 1);
const saveStatuses = vi.fn(async () => undefined);
vi.mock("@/lib/desk/whatsapp-store", () => ({ saveInbound, saveStatuses }));

type Cfg = { verify: string; secret: string; numbers: Array<{ phoneId: string; display: string; name: string }> };
const configs: Record<string, Cfg> = {};
const readOrgWa = vi.fn(async (org: string) => configs[org] ?? { verify: "", secret: "", numbers: [] });
vi.mock("@/lib/desk/whatsapp-config", () => ({ readOrgWa }));

const { GET, POST } = await import("./route");

const ctx = (org: string) => ({ params: Promise.resolve({ org }) });
const change = (phoneId: string, id: string) => ({
  field: "messages",
  value: {
    metadata: { phone_number_id: phoneId },
    contacts: [{ wa_id: "27821234567", profile: { name: "Thandi" } }],
    messages: [{ from: "27821234567", id, timestamp: "1766000000", type: "text", text: { body: "Hello" } }],
  },
});
const body = JSON.stringify({
  object: "whatsapp_business_account",
  entry: [{ changes: [change("222", "wamid.ours"), change("999", "wamid.theirs")] }],
});
const sign = (raw: string, secret: string) => "sha256=" + createHmac("sha256", secret).update(raw).digest("hex");
const post = (org: string, raw: string, sig?: string) =>
  POST(new Request(`http://x/api/whatsapp/webhook/${org}`, { method: "POST", body: raw, headers: sig ? { "x-hub-signature-256": sig } : {} }), ctx(org));
const verify = (org: string, token: string) =>
  GET(new Request(`http://x/api/whatsapp/webhook/${org}?hub.mode=subscribe&hub.verify_token=${token}&hub.challenge=777`), ctx(org));

beforeEach(() => {
  for (const k of Object.keys(configs)) delete configs[k];
  configs.orgA = { verify: "verify-a", secret: "secret-a", numbers: [{ phoneId: "222", display: "+27 10 000 0000", name: "A" }] };
  configs.orgB = { verify: "verify-b", secret: "secret-b", numbers: [{ phoneId: "999", display: "", name: "B" }] };
  saveInbound.mockClear();
  saveStatuses.mockClear();
  readOrgWa.mockClear();
});

describe("a workspace's WhatsApp webhook", () => {
  it("answers Meta's handshake with that workspace's verify token only", async () => {
    const ok = await verify("orgA", "verify-a");
    expect(ok.status).toBe(200);
    expect(await ok.text()).toBe("777");
    expect(readOrgWa).toHaveBeenCalledWith("orgA", { receiving: true });
    expect((await verify("orgA", "verify-b")).status).toBe(403);
    expect((await verify("orgC", "anything")).status).toBe(503);
    expect((await verify("bad id!", "verify-a")).status).toBe(404);
  });

  it("saves a delivery signed with that workspace's secret, for its own numbers only", async () => {
    const res = await post("orgA", body, sign(body, "secret-a"));
    expect(res.status).toBe(200);
    expect(saveInbound).toHaveBeenCalledWith("orgA", [expect.objectContaining({ id: "wamid.ours", via: "222", text: "Hello" })]);
  });

  it("refuses a delivery signed with another workspace's secret, or unsigned", async () => {
    expect((await post("orgA", body, sign(body, "secret-b"))).status).toBe(401);
    expect((await post("orgA", body)).status).toBe(401);
    expect(saveInbound).not.toHaveBeenCalled();
  });

  it("says it is not set up when the workspace has no secret or numbers", async () => {
    configs.orgA.numbers = [];
    expect((await post("orgA", body, sign(body, "secret-a"))).status).toBe(503);
    expect((await post("orgC", body, sign(body, "x"))).status).toBe(503);
  });
});
