import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/desk/http", () => ({
  deskJson: (body: unknown, status = 200) => Response.json(body, { status }),
  readJson: (req: Request) => req.json(),
  withDeskCaller: (fn: (c: unknown) => unknown) => fn({ orgId: "org1", uid: "u1", name: "Sam" }),
}));
vi.mock("@/lib/desk/people", () => ({ readDeskWho: async () => ({ role: "admin" }) }));
vi.mock("@/lib/desk/store", () => ({ readDeskCollections: async () => ({ leads: [] }), mutateDesk: vi.fn() }));

const chat = { waId: "27821234567", name: "Thandi", lead: null, lastAt: 1, lastText: "hi", lastDir: "in", lastInAt: Date.now(), unread: 0, via: "" };
const sendWa = vi.fn(async () => ({ id: "wamid.out", waId: "27821234567" }));
const saveOutbound = vi.fn(async () => undefined);
vi.mock("@/lib/desk/whatsapp-store", () => ({
  listChats: async () => [chat],
  readChat: async () => chat,
  readThread: async () => [],
  linkChat: vi.fn(),
  saveOutbound,
  sendWa,
}));

const lines = [
  { phoneId: "10000001", display: "+27 10 000 0001", name: "A" },
  { phoneId: "10000002", display: "+27 10 000 0002", name: "A" },
];
let cfg: Record<string, unknown> = {};
vi.mock("@/lib/desk/whatsapp-config", () => ({
  readOrgWa: async () => cfg,
  WA_NOT_IN_PLAN: "WhatsApp comes with the Growth and Business plans, or as an add-on on Starter.",
}));

const { GET, POST } = await import("./route");

const base = { token: "fake-token", secret: "fake-secret", verify: "v", version: "v23.0", template: "hello_world", templateLang: "en_US" };
const send = () =>
  POST(new Request("http://x/api/desk/whatsapp", { method: "POST", body: JSON.stringify({ action: "send", chat: chat.waId, text: "Hello" }) }));

beforeEach(() => {
  sendWa.mockClear();
  saveOutbound.mockClear();
  chat.via = "";
});

describe("the desk's WhatsApp inbox, per workspace", () => {
  it("reports a plan without WhatsApp, and refuses to send", async () => {
    cfg = { ...base, token: "", secret: "", phoneId: "", numbers: [], source: "none", included: false, limit: 0 };
    const get = await (await GET(new Request("http://x/api/desk/whatsapp"))).json();
    expect(get.setup).toEqual({
      sending: false,
      receiving: false,
      missing: ["access token", "app secret", "phone number"],
      template: "hello_world",
      included: false,
      perWorkspace: true,
      settingsUrl: "/settings?tab=integrations",
      numbers: [],
    });
    const res = await send();
    expect(res.status).toBe(403);
    expect((await res.json()).error).toMatch(/Growth and Business/);
    expect(sendWa).not.toHaveBeenCalled();
  });

  it("replies from the number the customer wrote to, else the first", async () => {
    cfg = { ...base, phoneId: "10000001", numbers: lines, source: "workspace", included: true, limit: 3 };
    const get = await (await GET(new Request("http://x/api/desk/whatsapp"))).json();
    expect(get.setup).toMatchObject({ sending: true, receiving: true, missing: [], included: true, numbers: [{ phoneId: "10000001", display: "+27 10 000 0001" }, { phoneId: "10000002", display: "+27 10 000 0002" }] });

    chat.via = "10000002";
    expect((await send()).status).toBe(200);
    expect(sendWa).toHaveBeenLastCalledWith(cfg, expect.objectContaining({ to: chat.waId }), "10000002");
    expect(saveOutbound).toHaveBeenLastCalledWith("org1", chat.waId, expect.objectContaining({ type: "text" }), { via: "10000002" });

    chat.via = "99999999"; // a number no longer connected
    await send();
    expect(sendWa).toHaveBeenLastCalledWith(cfg, expect.anything(), "10000001");
  });
});
