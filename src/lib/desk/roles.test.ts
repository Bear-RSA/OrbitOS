import { describe, expect, it, vi } from "vitest";
import type { DeskDoc, DeskOp } from "./ops";
import { checkOps, leadsBehind, viewFor, type DeskWho } from "./roles";
import type { DeskState } from "./store";

vi.mock("@/lib/firebase/admin", () => ({ adminDb: {} }));
const { deskRole, founderTitle, whoIn } = await import("./people");
type Person = Parameters<typeof whoIn>[0][number];

const admin: DeskWho = { role: "admin", user: "Zanele" };
const thandi: DeskWho = { role: "employee", user: "Thandi" };
const namesake: DeskWho = { role: "employee", user: null };

const line = (col: string, id: string, by = "Zanele") => ({ t: "", by, col, id, name: id, act: "changed" as const });

const state = {
  leads: {
    mine: { owner: "Thandi" },
    free: { name: "No owner yet" },
    theirs: { owner: "Sipho" },
    tender: { kind: "tender" },
  },
  proposals: {
    written: { by: "Thandi", lead: "theirs" },
    onMine: { by: "Sipho", lead: "mine" },
    other: { by: "Sipho", lead: "theirs" },
  },
  payouts: { a: { rep: "Thandi" }, b: { rep: "Sipho" } },
  money: { m: { amount: 1 } },
  invoices: { i: { number: "INV-0001", amount: 100 } },
  goals: { g: { target: 1 } },
  settings: { pricing: { basic: 1 }, finance: { balance: 5 } },
  events: { e: {} },
  history: [line("leads", "mine"), line("leads", "theirs"), line("money", "m", "Thandi"), line("events", "e")],
} as unknown as DeskState;

describe("viewFor", () => {
  it("gives an admin everything", () => {
    expect(viewFor(state, admin)).toBe(state);
  });

  it("gives an employee their own and unassigned leads, never tenders", () => {
    expect(Object.keys(viewFor(state, thandi).leads)).toEqual(["mine", "free"]);
  });

  it("gives an employee proposals they wrote or that sit on their leads", () => {
    expect(Object.keys(viewFor(state, thandi).proposals)).toEqual(["written", "onMine"]);
  });

  it("withholds company money, the bank balance and other people's commission", () => {
    const view = viewFor(state, thandi);
    expect(view.money).toBeUndefined();
    expect(view.goals).toBeUndefined();
    expect(view.invoices).toBeUndefined();
    expect(view.settings).toEqual({ pricing: { basic: 1 } });
    expect(Object.keys(view.payouts)).toEqual(["a"]);
  });

  it("withholds the history of what they cannot see", () => {
    expect(viewFor(state, thandi).history!.map((h) => h.id)).toEqual(["mine", "e"]);
  });

  it("gives someone with a shared name only the unassigned leads", () => {
    expect(Object.keys(viewFor(state, namesake).leads)).toEqual(["free"]);
    expect(viewFor(state, namesake).payouts).toEqual({});
  });
});

describe("checkOps", () => {
  const docs = new Map<string, DeskDoc | null>([
    ...Object.entries(state.leads).map(([id, d]) => [`leads:${id}`, d] as [string, DeskDoc]),
    ...Object.entries(state.proposals).map(([id, d]) => [`proposals:${id}`, d] as [string, DeskDoc]),
  ]);
  const run = (op: DeskOp, who = thandi) => {
    const leads = new Map(leadsBehind(docs, [op]).map((id) => [id, state.leads[id] ?? null]));
    return () => checkOps(docs, leads, [op], who);
  };

  it("lets an employee edit their lead and take a free one", () => {
    expect(run({ col: "leads", id: "mine", set: { stage: "Contacted" } })).not.toThrow();
    expect(run({ col: "leads", id: "free", set: { owner: "Thandi" } })).not.toThrow();
  });

  it.each<[string, DeskOp]>([
    ["edit someone else's lead", { col: "leads", id: "theirs", set: { owner: "Thandi" } }],
    ["give a lead away", { col: "leads", id: "mine", set: { owner: "Sipho" } }],
    ["delete a lead", { col: "leads", id: "mine", del: true }],
    ["touch a tender", { col: "leads", id: "tender", set: { stage: "Won" } }],
    ["turn a lead into a tender", { col: "leads", id: "mine", set: { kind: "tender" } }],
    ["edit someone else's proposal", { col: "proposals", id: "other", set: { once: 1 } }],
    ["attach a proposal to someone else's lead", { col: "proposals", id: "new", set: { lead: "theirs" } }],
    ["pay out commission", { col: "payouts", id: "p", set: { rep: "Thandi" } }],
    ["change money", { col: "money", id: "m", set: { amount: 2 } }],
    ["make an invoice", { col: "invoices", id: "i2", set: { number: "INV-0002" } }],
    ["change settings", { col: "settings", id: "pricing", set: {} }],
  ])("does not let an employee %s", (_, op) => {
    expect(run(op)).toThrow(expect.objectContaining({ status: 403 }));
    expect(run(op, admin)).not.toThrow();
  });

  it("lets an employee write proposals on leads they have", () => {
    expect(run({ col: "proposals", id: "new", set: { lead: "mine" } })).not.toThrow();
    expect(run({ col: "proposals", id: "onMine", set: { status: "Sent" } })).not.toThrow();
    expect(run({ col: "proposals", id: "written", set: { lead: "theirs", once: 1 } })).not.toThrow();
  });
});

describe("desk access from OrbitOS ranks", () => {
  it("makes Owners and Executives admins until an admin chooses otherwise", () => {
    expect(deskRole("OWNER", undefined)).toBe("admin");
    expect(deskRole("EXECUTIVE", undefined)).toBe("admin");
    expect(deskRole("MANAGER", undefined)).toBe("employee");
    expect(deskRole("MEMBER", "admin")).toBe("admin");
    expect(deskRole("EXECUTIVE", "employee")).toBe("employee");
  });

  it("never lowers an Owner", () => {
    expect(deskRole("owner", "employee")).toBe("admin");
  });

  it("does not match records by a name two people share", () => {
    const people = [
      { uid: "1", name: "Sam", role: "employee" },
      { uid: "2", name: "Sam", role: "employee" },
      { uid: "3", name: "Thandi", role: "employee" },
    ] as Person[];
    expect(whoIn(people, "1")).toEqual({ role: "employee", user: null });
    expect(whoIn(people, "3")).toEqual({ role: "employee", user: "Thandi" });
    expect(whoIn(people, "gone")).toEqual({ role: "employee", user: null });
  });
});

describe("founderTitle", () => {
  it("names a co-founder's title from their full or first name", () => {
    expect(founderTitle("Masibonge S. Mdlalose", "OWNER")).toBe("Director of Engineering & Systems Architecture");
    expect(founderTitle("Siyanda Simelane", "EXECUTIVE")).toBe("Director of Operations");
    expect(founderTitle("Bear Mdlalose", "OWNER")).toBe("Director of Engineering & Systems Architecture");
    expect(founderTitle("Simelane", "OWNER")).toBe("Director of Operations");
    expect(founderTitle("nhlanhla", "owner")).toBe("Director of Innovation & Product Strategy");
  });

  it("gives nothing to anyone else", () => {
    expect(founderTitle("Siyanda Simelane", "MEMBER")).toBeNull();
    expect(founderTitle("Siyanda Dube", "OWNER")).toBeNull();
    expect(founderTitle(undefined, "OWNER")).toBeNull();
  });
});
