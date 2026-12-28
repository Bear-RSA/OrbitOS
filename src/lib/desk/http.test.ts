import { describe, expect, it, vi } from "vitest";

vi.mock("./access", () => ({ isDeskOrg: () => true, requireDeskCaller: vi.fn() }));
vi.mock("./people", () => ({ readDeskWho: vi.fn() }));

import { deskJson } from "./http";

describe("deskJson", () => {
  it("answers a small body whole, never cached", async () => {
    const res = deskJson({ ok: true }, 201);
    expect(res.status).toBe(201);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ ok: true });
  });

  it("streams a body over the limit and it arrives intact", async () => {
    const leads = Array.from({ length: 6000 }, (_, i) => ({ id: `l${i}`, notes: "ü".repeat(200) }));
    const res = deskJson({ leads });
    const reader = res.body!.getReader();
    let chunks = 0;
    const parts: Uint8Array[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks++;
      parts.push(value);
    }
    expect(chunks).toBeGreaterThan(1);
    const text = new TextDecoder().decode(Buffer.concat(parts));
    expect(JSON.parse(text).leads[5999]).toEqual(leads[5999]);
  });
});
