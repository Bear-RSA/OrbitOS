import { beforeAll, describe, expect, it } from "vitest";
import { signChatTicket, verifyChatTicket } from "@/lib/calls/chat-ticket";

beforeAll(() => {
  process.env.CALENDAR_FEED_SECRET = "x".repeat(40);
});

const NOW = 1_800_000_000_000;
const ticket = { roomId: "room123", identity: "w_abc123", name: "Thandi (guest)", exp: NOW + 60_000 };

describe("call chat tickets", () => {
  it("round-trips a ticket we issued", () => {
    expect(verifyChatTicket(signChatTicket(ticket), NOW)).toEqual(ticket);
  });

  it("refuses one whose name was changed", () => {
    const [payload, mac] = signChatTicket(ticket).split(".");
    const forged = Buffer.from(JSON.stringify({ ...ticket, name: "The CEO" })).toString("base64url");
    expect(verifyChatTicket(`${forged}.${mac}`, NOW)).toBeNull();
    expect(payload).not.toBe(forged);
  });

  it("refuses one that has run out", () => {
    expect(verifyChatTicket(signChatTicket(ticket), ticket.exp + 1)).toBeNull();
  });

  it("refuses an identity that would be read as a field path", () => {
    expect(verifyChatTicket(signChatTicket({ ...ticket, identity: "a.b" }), NOW)).toBeNull();
  });

  it("refuses junk", () => {
    expect(verifyChatTicket("nope", NOW)).toBeNull();
    expect(verifyChatTicket(42, NOW)).toBeNull();
  });
});
