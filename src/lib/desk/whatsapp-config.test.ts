import { beforeEach, describe, expect, it, vi } from "vitest";

/* A tiny stand-in for the one Firestore document this module touches. */
const docs = new Map<string, Record<string, unknown>>();
const refAt = (path: string) => ({
  path,
  get: async () => ({ exists: docs.has(path), data: () => docs.get(path) }),
  set: async (v: Record<string, unknown>, o?: { merge?: boolean }) => void docs.set(path, o?.merge ? { ...docs.get(path), ...v } : { ...v }),
  delete: async () => void docs.delete(path),
});
const node = (path: string): unknown => ({
  collection: (c: string) => ({ doc: (d: string) => ({ ...refAt(`${path}${c}/${d}`), ...(node(`${path}${c}/${d}/`) as object) }) }),
});
const adminDb = {
  ...(node("") as object),
  runTransaction: async <T>(fn: (tx: unknown) => Promise<T>) =>
    fn({ get: (r: { get: () => unknown }) => r.get(), set: (r: { set: (...a: unknown[]) => unknown }, v: unknown, o: unknown) => r.set(v, o) }),
};
vi.mock("@/lib/firebase/admin", () => ({ adminDb }));

const limits: Record<string, number> = {};
vi.mock("@/lib/auth/permissions", () => ({
  resolveOrgPlan: async (org: string) => ({ org }),
  planLimit: (plan: { org: string }) => (plan.org === "home" ? -1 : (limits[plan.org] ?? 0)),
}));
vi.mock("./access-client", () => ({ isDeskOrg: (org: string) => org === "home" }));

const { readOrgWa, readWaSummary, removeOrgWa, saveOrgWa, ensureVerifyToken, WaSetupError } = await import("./whatsapp-config");

const TOKEN = "fake-token-for-tests-only-0000";
const SECRET = "fakeappsecretfortests";
const path = (org: string) => `organizations/${org}/integrations/whatsapp`;

/** Meta, answering for the numbers it knows. */
const meta = (known: string[], status = 400, error: Record<string, unknown> = { code: 100, message: "Unsupported get request" }) =>
  vi.fn(async (url: string | URL | Request) => {
    const id = String(url).split("/").pop()!.split("?")[0];
    if (known.includes(id)) return Response.json({ display_phone_number: `+27 10 000 ${id.slice(-4)}`, verified_name: "Acme", id });
    return Response.json({ error }, { status });
  }) as unknown as typeof fetch;

beforeEach(() => {
  docs.clear();
  for (const k of Object.keys(limits)) delete limits[k];
  vi.unstubAllEnvs();
  vi.stubEnv("CALENDAR_FEED_SECRET", "x".repeat(40));
  for (const k of ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_VERIFY_TOKEN", "WHATSAPP_APP_SECRET"]) vi.stubEnv(k, "");
});

describe("saving a workspace's WhatsApp details", () => {
  it("checks each number with Meta, seals the secrets and opens them again", async () => {
    limits.growth = 1;
    const f = meta(["10000001"]);
    await saveOrgWa("growth", { token: TOKEN, appSecret: SECRET, numbers: ["10000001"] }, "Owner", f);
    expect(f).toHaveBeenCalledWith(
      "https://graph.facebook.com/v23.0/10000001?fields=display_phone_number,verified_name",
      expect.objectContaining({ headers: { Authorization: `Bearer ${TOKEN}` } })
    );
    const stored = docs.get(path("growth"))!;
    expect(JSON.stringify(stored)).not.toContain(TOKEN);
    expect(JSON.stringify(stored)).not.toContain(SECRET);
    expect(stored.tokenHint).toBe("0000");
    expect(String(stored.verifyToken).length).toBeGreaterThanOrEqual(32);

    const cfg = await readOrgWa("growth");
    expect(cfg).toMatchObject({ source: "workspace", token: TOKEN, secret: SECRET, phoneId: "10000001", template: "hello_world", templateLang: "en_US", included: true, limit: 1 });
    expect(cfg.numbers).toEqual([{ phoneId: "10000001", display: "+27 10 000 0001", name: "Acme" }]);

    const summary = await readWaSummary("growth");
    expect(summary).toMatchObject({ tokenSaved: true, tokenHint: "0000", secretSaved: true });
    expect(JSON.stringify(summary)).not.toContain(TOKEN);

    // A blank token and secret keep the saved ones.
    await saveOrgWa("growth", { numbers: ["10000001"], template: "welcome_v2", templateLang: "en" }, "Owner", f);
    expect(await readOrgWa("growth")).toMatchObject({ token: TOKEN, secret: SECRET, template: "welcome_v2", templateLang: "en" });
  });

  it("refuses more numbers than the plan includes, and any when it has none", async () => {
    limits.growth = 1;
    const f = meta(["10000001", "10000002"]);
    await expect(saveOrgWa("growth", { token: TOKEN, appSecret: SECRET, numbers: ["10000001", "10000002"] }, "O", f)).rejects.toThrow(/plan includes 1 WhatsApp number\./);
    await expect(saveOrgWa("starter", { token: TOKEN, appSecret: SECRET, numbers: ["10000001"] }, "O", f)).rejects.toThrow(/Growth and Business/);
    limits.business = 3;
    await saveOrgWa("business", { token: TOKEN, appSecret: SECRET, numbers: ["10000001", "10000002"] }, "O", f);
    expect((await readOrgWa("business")).numbers).toHaveLength(2);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("refuses a phone number id that is not 8 to 20 digits", async () => {
    limits.growth = 1;
    const f = meta([]);
    for (const bad of ["1234", "abc12345678", "1".repeat(21)]) {
      await expect(saveOrgWa("growth", { token: TOKEN, appSecret: SECRET, numbers: [bad] }, "O", f)).rejects.toBeInstanceOf(WaSetupError);
    }
    await expect(saveOrgWa("growth", { token: TOKEN, appSecret: SECRET, numbers: [] }, "O", f)).rejects.toThrow(/at least one/);
    expect(f).not.toHaveBeenCalled();
  });

  it("saves nothing when Meta refuses the token or the number", async () => {
    limits.growth = 1;
    await expect(
      saveOrgWa("growth", { token: TOKEN, appSecret: SECRET, numbers: ["10000001"] }, "O", meta([], 401, { code: 190, message: "Invalid OAuth access token" }))
    ).rejects.toThrow(/Meta refused the access token: Invalid OAuth access token/);
    await expect(saveOrgWa("growth", { token: TOKEN, appSecret: SECRET, numbers: ["10000009"] }, "O", meta(["10000001"]))).rejects.toThrow(
      /did not accept phone number id 10000009/
    );
    const down = vi.fn(async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    await expect(saveOrgWa("growth", { token: TOKEN, appSecret: SECRET, numbers: ["10000001"] }, "O", down)).rejects.toThrow(/Could not reach Meta/);
    expect(docs.has(path("growth"))).toBe(false);
  });

  it("asks for the token and secret the first time", async () => {
    limits.growth = 1;
    await expect(saveOrgWa("growth", { numbers: ["10000001"] }, "O", meta(["10000001"]))).rejects.toThrow(/access token/);
    await expect(saveOrgWa("growth", { token: TOKEN, numbers: ["10000001"] }, "O", meta(["10000001"]))).rejects.toThrow(/app secret/);
  });
});

describe("reading a workspace's WhatsApp details", () => {
  it("leaves out numbers past the plan, and all of them when WhatsApp is not in the plan", async () => {
    limits.biz = 3;
    await saveOrgWa("biz", { token: TOKEN, appSecret: SECRET, numbers: ["10000001", "10000002", "10000003"] }, "O", meta(["10000001", "10000002", "10000003"]));
    limits.biz = 1; // downgraded
    expect((await readOrgWa("biz")).numbers.map((n) => n.phoneId)).toEqual(["10000001"]);
    limits.biz = 0;
    expect(await readOrgWa("biz")).toMatchObject({ included: false, numbers: [], phoneId: "" });
  });

  it("falls back to the server's values for the home workspace with nothing saved", async () => {
    vi.stubEnv("WHATSAPP_TOKEN", "env-token");
    vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", "55500011");
    vi.stubEnv("WHATSAPP_APP_SECRET", "env-secret");
    vi.stubEnv("WHATSAPP_VERIFY_TOKEN", "env-verify");
    expect(await readOrgWa("home")).toMatchObject({
      source: "env",
      token: "env-token",
      secret: "env-secret",
      verify: "env-verify",
      phoneId: "55500011",
      numbers: [{ phoneId: "55500011", display: "", name: "" }],
      included: true,
    });
    // Another workspace never sees the server's values.
    expect(await readOrgWa("other")).toMatchObject({ source: "none", token: "", numbers: [] });
  });

  it("makes the verify token once, and keeps it when disconnecting", async () => {
    limits.growth = 1;
    const first = await ensureVerifyToken("growth");
    expect(first).toMatch(/^[\w-]{32,}$/);
    expect(await ensureVerifyToken("growth")).toBe(first);
    await saveOrgWa("growth", { token: TOKEN, appSecret: SECRET, numbers: ["10000001"] }, "O", meta(["10000001"]));
    expect((await readOrgWa("growth")).verify).toBe(first);
    await removeOrgWa("growth");
    expect(docs.get(path("growth"))).toEqual({ verifyToken: first });
    expect(await readOrgWa("growth")).toMatchObject({ source: "none", token: "", verify: first });
  });
});
