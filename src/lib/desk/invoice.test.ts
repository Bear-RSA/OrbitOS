import { describe, expect, it } from "vitest";
import { cleanCompany, cleanInvoice, invoiceHtml, invoiceProblems, invoiceTotals } from "./invoice";
import { paperLook } from "./paper-look";

const co = cleanCompany({ name: "Studio", bank: "Bank", account: "123", branch: "250655" });
const inv = (extra: Record<string, unknown> = {}) =>
  cleanInvoice({
    number: "INV-0001",
    issued: "2026-12-16",
    due: "2026-12-23",
    client: { name: "Client" },
    lines: [
      { name: "Website", qty: 1, price: 2000 },
      { name: "Hosting", qty: 1, price: 249, monthly: true },
    ],
    ...extra,
  });

describe("invoiceTotals", () => {
  it("adds no VAT when the company has no VAT number", () => {
    expect(invoiceTotals(inv(), co)).toMatchObject({ sub: 2249, vat: 0, total: 2249, due: 2249, monthly: true });
  });

  it("adds VAT at 15% once a VAT number is set", () => {
    const t = invoiceTotals(inv(), { ...co, vat: "4000000000" });
    expect(t).toMatchObject({ sub: 2249, vat: 337.35, total: 2586.35 });
  });

  it("asks for the share on a deposit and the rest on a balance", () => {
    expect(invoiceTotals(inv({ kind: "deposit", pct: 50 }), co).due).toBe(1124.5);
    expect(invoiceTotals(inv({ kind: "balance", pct: 40 }), co).due).toBe(1349.4);
  });
});

describe("cleanInvoice", () => {
  it("drops empty lines, bad dates and clamps the share", () => {
    const i = cleanInvoice({ kind: "deposit", pct: 500, issued: "soon", lines: [{ name: "", qty: 1 }, { name: "A", qty: 0 }, { name: "B", qty: 2, price: "10" }] });
    expect(i.pct).toBe(99);
    expect(i.issued).toBe("");
    expect(i.lines).toEqual([{ name: "B", detail: "", qty: 2, price: 10, monthly: false }]);
  });
});

describe("invoiceProblems", () => {
  it("needs a client, a line, a number and somewhere to pay", () => {
    expect(invoiceProblems(inv(), co)).toEqual([]);
    expect(invoiceProblems(cleanInvoice({}), cleanCompany({}))).toHaveLength(4);
  });
});

describe("invoiceHtml", () => {
  it("escapes what the desk sends and loads nothing", () => {
    const html = invoiceHtml(inv({ client: { name: '<img src=x onerror="alert(1)">' } }), co);
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
    expect(html).toContain("default-src 'none'");
  });

  it("carries the MiraiStack logo and colours only on MiraiStack's own invoices", () => {
    const ours = invoiceHtml(inv(), { ...co, name: "MiraiStack", look: paperLook(null, null, true) });
    expect(ours).toContain('<img class="logo" src="data:image/jpeg;base64,');
    expect(ours).toContain("img-src data:");
    expect(ours).toContain("#00f7ff");
    expect(invoiceHtml(inv(), co)).not.toContain('class="logo"');
    expect(invoiceHtml(inv(), co)).toContain("<b>Studio</b>");
    // A workspace that merely calls itself MiraiStack is not MiraiStack.
    const named = invoiceHtml(inv(), { ...co, name: "MiraiStack", look: paperLook(null, null, false) });
    expect(named).not.toContain('class="logo"');
    expect(named).not.toContain("#00f7ff");
  });

  it("puts MiraiStack's accounts address on its own papers, and leaves everyone else's alone", () => {
    expect(cleanCompany({ name: "MiraiStack", email: "info@miraistack.co.za" }, paperLook(null, null, true)).email).toBe("accounts@miraistack.co.za");
    expect(cleanCompany({ name: "Fitsocial", email: "hello@fitsocial.example" }, paperLook(null, null, false)).email).toBe("hello@fitsocial.example");
    expect(cleanCompany({ email: "hello@fitsocial.example" }).email).toBe("hello@fitsocial.example");
    const html = invoiceHtml(inv(), cleanCompany({ ...co, name: "MiraiStack" }, paperLook(null, null, true)));
    expect(html).toContain("accounts@miraistack.co.za");
  });

  it("has no company name of its own when none is set", () => {
    expect(cleanCompany({}).name).toBe("");
  });

  it("is a tax invoice only for a VAT-registered company", () => {
    expect(invoiceHtml(inv(), co)).not.toContain("Tax invoice");
    expect(invoiceHtml(inv(), { ...co, vat: "4000000000" })).toContain("Tax invoice");
  });
});
