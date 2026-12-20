import { beforeEach, describe, expect, it, vi } from "vitest";

const sendMail = vi.fn();
const close = vi.fn();
const mutateDesk = vi.fn();
let role = "admin";
let mailbox: object | null = { transport: { sendMail, close }, user: "lu@miraistack.example" };

vi.mock("./mailer", () => ({
  openMailbox: vi.fn(async () => mailbox),
  explainMailError: (e: Error) => `Zoho said: ${e.message}`,
}));
vi.mock("./people", () => ({ readDeskWho: vi.fn(async () => ({ role, name: "Lu" })) }));
vi.mock("./store", () => ({
  mutateDesk: (...a: unknown[]) => mutateDesk(...a),
  readDeskCollections: vi.fn(async () => ({
    settings: [{ id: "invoicing", name: "MiraiStack", bank: "FNB", account: "620012", branch: "250655" }],
    invoices: [
      { id: "inv-1", number: "INV-0001", status: "Sent", due: "2026-12-10", sentTo: "a@client.example", lead: "lead-a", client: { name: "A", contact: "Ann" }, lines: [{ name: "Site", qty: 1, price: 1000 }] },
      { id: "inv-2", number: "INV-0002", status: "Sent", due: "2026-12-12", sentTo: "b@client.example", client: { name: "B" }, lines: [{ name: "Site", qty: 1, price: 500 }] },
      { id: "inv-3", number: "INV-0003", status: "Paid", due: "2026-12-01", sentTo: "c@client.example", client: { name: "C" }, lines: [{ name: "Site", qty: 1, price: 500 }] },
    ],
  })),
  readSenderCompany: vi.fn(async () => "Fallback Co"),
  readBusinessEmails: vi.fn(async () => ({ accounts: "accounts@studio.example", outreach: "" })),
}));
vi.mock("@/lib/utils/dates", () => ({ toDateKeyInZone: () => "2026-12-16" }));

const { sendReminders } = await import("./reminders-send");

beforeEach(() => {
  sendMail.mockReset().mockResolvedValue({ messageId: "m-1" });
  close.mockReset();
  mutateDesk.mockReset().mockResolvedValue(undefined);
  role = "admin";
  mailbox = { transport: { sendMail, close }, user: "lu@miraistack.example" };
});

describe("sending payment reminders", () => {
  it("sends each one due from the sender's mailbox, and records it on the invoice and the client", async () => {
    const run = await sendReminders({ orgId: "o", sender: { uid: "u", name: "Lu" }, auto: true });
    expect(run.sent.map((s) => [s.number, s.step])).toEqual([
      ["INV-0001", "late-3"],
      ["INV-0002", "late-3"],
    ]);
    expect(sendMail).toHaveBeenCalledTimes(2);
    expect(sendMail.mock.calls[0][0]).toMatchObject({ from: { name: "Lu | MiraiStack", address: "lu@miraistack.example" }, to: ["a@client.example"], replyTo: "accounts@studio.example" });
    const [, ops] = mutateDesk.mock.calls[0];
    expect(ops[0]).toMatchObject({ col: "invoices", id: "inv-1", push: { field: "reminders", item: { step: "late-3", auto: true } } });
    expect(ops[1]).toMatchObject({ col: "leads", id: "lead-a" });
    expect(close).toHaveBeenCalled();
  });

  it("sends only the ones asked for, and reports a failed send without stopping the rest", async () => {
    sendMail.mockRejectedValueOnce(new Error("535 auth"));
    const run = await sendReminders({ orgId: "o", sender: { uid: "u", name: "Lu" }, auto: false });
    expect(run.failed).toEqual([{ id: "inv-1", number: "INV-0001", error: "Zoho said: 535 auth" }]);
    expect(run.sent.map((s) => s.id)).toEqual(["inv-2"]);
    expect(mutateDesk).toHaveBeenCalledTimes(1);

    sendMail.mockClear();
    const one = await sendReminders({ orgId: "o", sender: { uid: "u", name: "Lu" }, ids: ["inv-2"], auto: false });
    expect(one.sent.map((s) => s.id)).toEqual(["inv-2"]);
    expect(sendMail).toHaveBeenCalledTimes(1);
  });

  it("refuses a sender who is not an admin, or has no mailbox", async () => {
    role = "employee";
    await expect(sendReminders({ orgId: "o", sender: { uid: "u", name: "Lu" }, auto: true })).rejects.toThrow(/not a desk admin/);
    role = "admin";
    mailbox = null;
    await expect(sendReminders({ orgId: "o", sender: { uid: "u", name: "Lu" }, auto: true })).rejects.toThrow(/connected a mailbox/);
  });
});
