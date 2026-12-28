import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import { generateToken, hashToken, withinTokenAllowance } from "./tokens";

/* After a downgrade a person can hold more tokens than the plan allows:
   their oldest live tokens, up to the limit, keep working, and the rest
   are refused until some are revoked. */

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-27T10:00:00Z");
const ts = (ms: number) => ({ toMillis: () => ms });

const tokens = new Map<string, Record<string, unknown>>();
let planLimit = 2;

vi.mock("@/lib/auth/permissions", () => ({ resolveApiTokenLimit: async () => planLimit }));
vi.mock("@/lib/access/pages", () => ({ canOpenPage: () => true }));
vi.mock("@/lib/auth/caller", () => ({ pageRefusal: () => "No." }));
vi.mock("@/lib/firebase/admin", () => ({
  adminDb: {
    collection: (c: string) => ({
      doc: (id: string) => ({
        get: async () => {
          if (c === "api_tokens") return { exists: tokens.has(id), data: () => tokens.get(id), ref: { update: async () => undefined } };
          if (c === "users") return { exists: true, data: () => ({ orgId: "org1", name: "Ann", role: "OWNER" }) };
          return { exists: true, data: () => ({}) };
        },
        set: async () => undefined,
      }),
      where: (field: string, _op: string, value: unknown) => ({
        get: async () => ({
          docs: [...tokens.entries()]
            .filter(([, t]) => t[field] === value)
            .map(([id, t]) => ({ id, data: () => t })),
        }),
      }),
    }),
    runTransaction: async <T>(fn: (tx: unknown) => Promise<T>) =>
      fn({ get: async () => ({ exists: false, data: () => undefined }), set: () => undefined }),
  },
}));

const { apiRoute } = await import("./request");
const handler = apiRoute({ scope: "read", kind: "read" }, async () => NextResponse.json({ ok: true }));

function hold(createdDaysAgo: number, extra: Record<string, unknown> = {}): string {
  const token = generateToken();
  tokens.set(hashToken(token), {
    uid: "u1",
    orgId: "org1",
    name: "t",
    scopes: ["read"],
    createdAt: ts(Date.now() - createdDaysAgo * DAY),
    expiresAt: ts(Date.now() + 30 * DAY),
    lastUsedAt: ts(Date.now()),
    revokedAt: null,
    ...extra,
  });
  return token;
}

const call = (token: string) =>
  handler(new NextRequest("https://example.test/api/v1/tasks", { headers: { authorization: `Bearer ${token}` } }), {
    params: Promise.resolve({}),
  });

beforeEach(() => {
  tokens.clear();
  planLimit = 2;
});

describe("tokens over the plan limit", () => {
  it("lets the oldest tokens up to the limit work, and refuses the rest", async () => {
    const oldest = hold(30);
    const middle = hold(20);
    const newest = hold(10);
    expect((await call(oldest)).status).toBe(200);
    expect((await call(middle)).status).toBe(200);
    expect((await call(newest)).status).toBe(402);
  });

  it("lets a refused token work again once an older one is revoked", async () => {
    const oldest = hold(30);
    hold(20);
    const newest = hold(10);
    tokens.set(hashToken(oldest), { ...tokens.get(hashToken(oldest)), revokedAt: ts(Date.now()) });
    expect((await call(newest)).status).toBe(200);
  });

  it("doesn't count expired tokens, or tokens from another workspace", async () => {
    hold(30, { expiresAt: ts(Date.now() - DAY) });
    hold(25, { orgId: "org2" });
    hold(20);
    const newest = hold(10);
    expect((await call(newest)).status).toBe(200);
  });

  it("still refuses every token on a plan without API access", async () => {
    planLimit = 0;
    expect((await call(hold(30))).status).toBe(402);
  });

  it("skips the count when the plan sets no limit", async () => {
    planLimit = -1;
    for (let i = 0; i < 12; i++) hold(30 - i);
    expect((await call(hold(1))).status).toBe(200);
  });
});

describe("withinTokenAllowance", () => {
  const t = (id: string, createdAt: number, extra: Record<string, unknown> = {}) =>
    ({ id, orgId: "org1", createdAt: ts(createdAt), revokedAt: null, expiresAt: null, ...extra }) as never;

  it("keeps the oldest live tokens, breaking ties by id", () => {
    const held = [t("c", NOW - DAY), t("a", NOW - 3 * DAY), t("b", NOW - 3 * DAY)];
    expect(withinTokenAllowance(held, "a", "org1", 2, NOW)).toBe(true);
    expect(withinTokenAllowance(held, "b", "org1", 2, NOW)).toBe(true);
    expect(withinTokenAllowance(held, "c", "org1", 2, NOW)).toBe(false);
    expect(withinTokenAllowance(held, "c", "org1", 3, NOW)).toBe(true);
  });

  it("refuses everything at a limit of 0, and a token that isn't held", () => {
    expect(withinTokenAllowance([t("a", NOW)], "a", "org1", 0, NOW)).toBe(false);
    expect(withinTokenAllowance([t("a", NOW)], "z", "org1", 5, NOW)).toBe(false);
  });
});
