import { describe, expect, it } from "vitest";
import { businessEmailsFrom, businessEmailsOf, cleanBusinessEmails } from "./business-emails";

describe("business emails", () => {
  it("keeps two addresses, lower-cased, and allows either to be empty", () => {
    expect(cleanBusinessEmails({ accounts: " Accounts@Fitsocial.co.za ", outreach: "" })).toEqual({ accounts: "accounts@fitsocial.co.za", outreach: "" });
  });

  it("refuses an address that isn't one", () => {
    expect(cleanBusinessEmails({ accounts: "not an email" })).toEqual({ error: "Check the accounts email address" });
    expect(cleanBusinessEmails({ outreach: "a@b" })).toEqual({ error: "Check the outreach email address" });
    expect(cleanBusinessEmails({ outreach: "x@y.co, z@w.co" })).toEqual({ error: "Check the outreach email address" });
  });

  it("uses what was saved first", () => {
    expect(businessEmailsFrom({ accounts: "pay@fit.co.za", outreach: "hi@fit.co.za" }, { email: "old@fit.co.za" }, false)).toEqual({ accounts: "pay@fit.co.za", outreach: "hi@fit.co.za" });
    expect(businessEmailsFrom({ accounts: "pay@mirai.example", outreach: "" }, null, true)).toEqual({ accounts: "pay@mirai.example", outreach: "outreach@miraistack.co.za" });
  });

  it("falls back to the invoicing email, and to MiraiStack's own addresses only for MiraiStack", () => {
    expect(businessEmailsFrom(null, { email: "books@fit.co.za" }, false)).toEqual({ accounts: "books@fit.co.za", outreach: "" });
    expect(businessEmailsFrom(null, null, false)).toEqual({ accounts: "", outreach: "" });
    expect(businessEmailsFrom(null, { email: "info@miraistack.co.za" }, true)).toEqual({ accounts: "accounts@miraistack.co.za", outreach: "outreach@miraistack.co.za" });
  });

  it("reads them from the desk's settings records", () => {
    const settings = [{ id: "invoicing", email: "books@fit.co.za" }, { id: "emails", outreach: "sales@fit.co.za" }];
    expect(businessEmailsOf(settings, false)).toEqual({ accounts: "books@fit.co.za", outreach: "sales@fit.co.za" });
  });
});
