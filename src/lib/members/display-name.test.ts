import { beforeEach, describe, expect, it, vi } from "vitest";

const members: { id: string; name: string }[] = [];
const desk = { leads: [] as Record<string, unknown>[], proposals: [] as Record<string, unknown>[], payouts: [] as Record<string, unknown>[] };

vi.mock("@/lib/firebase/admin", () => ({
  adminDb: {
    collection: () => ({
      where: () => ({
        select: () => ({ get: async () => ({ docs: members.map((m) => ({ id: m.id, data: () => ({ name: m.name }) })) }) }),
      }),
    }),
  },
}));
vi.mock("@/lib/desk/store", () => ({ readDeskCollections: async () => desk }));

import { cleanDisplayName, nameRefusal } from "./display-name";

beforeEach(() => {
  members.length = 0;
  members.push({ id: "me", name: "Thandi" }, { id: "sipho", name: "Sipho Dlamini" });
  desk.leads = [{ owner: "Lerato" }];
  desk.proposals = [];
  desk.payouts = [{ rep: "Former Rep" }];
});

describe("nameRefusal", () => {
  it("tidies spacing before comparing", () => {
    expect(cleanDisplayName("  Sipho   Dlamini ")).toBe("Sipho Dlamini");
  });

  it("lets a person keep their own name and take a free one", async () => {
    expect(await nameRefusal("org", "me", "thandi", "Thandi")).toBeNull();
    expect(await nameRefusal("org", "me", "Thandi M", "Thandi")).toBeNull();
  });

  it("refuses a colleague's name, whatever the case", async () => {
    expect(await nameRefusal("org", "me", "sipho dlamini", "Thandi")).toMatch(/already goes by/);
  });

  it("refuses a name still on leads or commission, including a former colleague's", async () => {
    expect(await nameRefusal("org", "me", "Lerato", "Thandi")).toMatch(/already on leads/);
    expect(await nameRefusal("org", "me", "Former Rep", "Thandi")).toMatch(/already on leads/);
  });

  it("refuses a name too short or too long", async () => {
    expect(await nameRefusal("org", "me", "T")).toMatch(/between 2 and 80/);
    expect(await nameRefusal("org", "me", "x".repeat(81))).toMatch(/between 2 and 80/);
  });
});
