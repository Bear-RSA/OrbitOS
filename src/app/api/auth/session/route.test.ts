import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { verifyIdToken, createSessionCookie } = vi.hoisted(() => ({ verifyIdToken: vi.fn(), createSessionCookie: vi.fn() }));
vi.mock("@/lib/firebase/admin", () => ({ adminAuth: { verifyIdToken, createSessionCookie } }));

import { POST } from "./route";

const post = (headers: Record<string, string>, body: string = JSON.stringify({ idToken: "tok" })) =>
  POST(new NextRequest("https://www.orbit-os.co.za/api/auth/session", { method: "POST", headers: { host: "www.orbit-os.co.za", ...headers }, body }));

beforeEach(() => {
  verifyIdToken.mockReset().mockResolvedValue({ uid: "u1" });
  createSessionCookie.mockReset().mockResolvedValue("cookie");
});

describe("POST /api/auth/session", () => {
  it("mints a session for the app's own JSON request", async () => {
    const res = await post({ "content-type": "application/json", origin: "https://www.orbit-os.co.za" });
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("cookie");
  });

  it("refuses a form post from another site (login CSRF)", async () => {
    const res = await post({ "content-type": "application/x-www-form-urlencoded" }, "idToken=tok");
    expect(res.status).toBe(403);
    expect(createSessionCookie).not.toHaveBeenCalled();
  });

  it("refuses JSON sent from another origin", async () => {
    const res = await post({ "content-type": "application/json", origin: "https://evil.example" });
    expect(res.status).toBe(403);
    expect(createSessionCookie).not.toHaveBeenCalled();
  });
});
