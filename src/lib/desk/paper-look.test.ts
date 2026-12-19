import { describe, expect, it } from "vitest";
import { BRAND, MIRAISTACK_LOGO } from "./brand";
import { cleanCompany, cleanInvoice, invoiceHtml } from "./invoice";
import {
  cleanBrand,
  cleanColor,
  cleanLogo,
  contrast,
  DEFAULT_FOOTERS,
  MAX_LOGO_CHARS,
  paperLook,
  paperLookFrom,
  paperTheme,
  previewLook,
  readableOnWhite,
} from "./paper-look";
import { cleanPayslip, payslipHtml } from "./payslip";
import { cleanReceipt, receiptHtml } from "./receipt";

// A 1x1 PNG.
const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

describe("cleanColor", () => {
  it("keeps #rrggbb, widens #rgb and drops the rest", () => {
    expect(cleanColor("#AABBCC")).toBe("#aabbcc");
    expect(cleanColor("#abc")).toBe("#aabbcc");
    expect(cleanColor("red")).toBe("");
    expect(cleanColor("#12345")).toBe("");
    expect(cleanColor("#123456;background:url(x)")).toBe("");
  });
});

describe("cleanBrand", () => {
  it("falls back to the standard look and trims footers", () => {
    const b = cleanBrand({ font: "comic", header: "neon", footers: { invoice: "  Thanks!  ", other: "x" } });
    expect(b).toEqual({ color: "", accent: "", font: "sans", header: "band", footers: { invoice: "Thanks!", receipt: "", payslip: "", proposal: "" } });
    expect(cleanBrand({ footers: { payslip: "y".repeat(900) } }).footers.payslip).toHaveLength(400);
  });
});

describe("cleanLogo", () => {
  it("keeps a real PNG", () => expect(cleanLogo(PNG)).toBe(PNG));
  it("refuses a PNG label on other bytes, SVG, and anything too big", () => {
    expect(cleanLogo("data:image/png;base64,/9j/4AAQSkZJRg==")).toBe("");
    expect(cleanLogo("data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=")).toBe("");
    expect(cleanLogo(PNG + "A".repeat(MAX_LOGO_CHARS))).toBe("");
    expect(cleanLogo('data:image/png;base64,iVBORw0KGgo" onerror="x')).toBe("");
  });
});

describe("paperTheme", () => {
  it("is MiraiStack's palette and logo for the home workspace until it picks colours", () => {
    const t = paperTheme(paperLook(null, null, true));
    expect(t.head.bg).toBe(BRAND.night);
    expect(t.logo).toBe(MIRAISTACK_LOGO);
    expect(t.accent).toBe(BRAND.teal);
  });

  it("never gives MiraiStack's logo to another workspace, whatever it is called", () => {
    const t = paperTheme(paperLook(null, null));
    expect(t.logo).toBe("");
    expect(t.head.bg).not.toBe(BRAND.night);
  });

  it("keeps the home flag through an unsaved preview", () => {
    const t = paperTheme(previewLook({ look: { brand: { header: "band" } } }, paperLook(null, null, true)));
    expect(t.logo).toBe(MIRAISTACK_LOGO);
  });

  it("puts dark text on a light band and keeps the accent readable on white", () => {
    const t = paperTheme(paperLook({ color: "#ffd84d", accent: "#ffe680" }, null));
    expect(t.head.bg).toBe("#ffd84d");
    expect(t.head.fg).toBe("#16181d");
    expect(contrast(t.accent, "#ffffff")).toBeGreaterThanOrEqual(4.5);
    expect(t.logo).toBe("");
  });

  it("puts white text on a dark band", () => {
    const t = paperTheme(paperLook({ color: "#0b1f4d" }, null));
    expect(t.head.fg).toBe("#ffffff");
    expect(t.strong.bg).toBe("#0b1f4d");
  });

  it("uses the uploaded logo, and a white header when asked", () => {
    const t = paperTheme(paperLook({ header: "light", color: "#aa0000" }, { logo: PNG }));
    expect(t.logo).toBe(PNG);
    expect(t.head.bg).toBe("#ffffff");
  });

  it("readableOnWhite leaves a dark colour alone", () => {
    expect(readableOnWhite("#102030")).toBe("#102030");
  });
});

describe("previewLook", () => {
  const saved = paperLook({ color: "#111111" }, { logo: PNG });
  it("shows unsaved branding in a preview", () => {
    const l = previewLook({ format: "html", look: { brand: { color: "#22aa66" }, logo: "" } }, saved);
    expect(l.brand.color).toBe("#22aa66");
    expect(l.logo).toBe("");
  });
  it("never lets a PDF use unsaved branding", () => {
    expect(previewLook({ format: "pdf", look: { brand: { color: "#22aa66" } } }, saved)).toBe(saved);
  });
});

describe("the papers", () => {
  const look = paperLookFrom([
    { id: "brand", color: "#7a1fa2", accent: "#ff9800", font: "serif", footers: { invoice: "Banking with FNB.", payslip: "Payroll queries: hr@example.co.za", receipt: "Ngiyabonga!" } },
    { id: "logo", logo: PNG },
  ]);
  const co = cleanCompany({ name: "Purple Studio", bank: "FNB", account: "1", branch: "2" }, look);

  it("an invoice carries the logo, the colours, the typeface and the footer", () => {
    const html = invoiceHtml(cleanInvoice({ number: "INV-1", client: { name: "A" }, lines: [{ name: "Work", qty: 1, price: 10 }] }), co);
    expect(html).toContain(`src="${PNG}"`);
    expect(html).toContain("#7a1fa2");
    expect(html).toContain("Georgia");
    expect(html).toContain("Banking with FNB.");
    expect(html).not.toContain(DEFAULT_FOOTERS.invoice);
  });

  it("a payslip and a receipt are branded too", () => {
    const slip = payslipHtml(cleanPayslip({ number: "PS-1", period: "2026-12", employee: { name: "N" }, gross: 5000 }), co);
    expect(slip).toContain(`src="${PNG}"`);
    expect(slip).toContain("#7a1fa2");
    expect(slip).toContain("Payroll queries: hr@example.co.za");
    expect(slip).toContain("img-src data:");
    const rc = receiptHtml(cleanReceipt({ number: "RC-1", date: "2026-12-01", amount: 10, client: { name: "A" } }), co);
    expect(rc).toContain(`src="${PNG}"`);
    expect(rc).toContain("Ngiyabonga!");
  });

  it("a footer is escaped", () => {
    const evil = cleanCompany({ name: "X" }, paperLook({ footers: { payslip: "<script>x</script>" } }, null));
    const slip = payslipHtml(cleanPayslip({ number: "PS-1", period: "2026-12", employee: { name: "N" }, gross: 5000 }), evil);
    expect(slip).not.toContain("<script>x");
    expect(slip).toContain("&lt;script&gt;");
  });

  it("MiraiStack's payslip is no longer plain: its band and logo show", () => {
    const slip = payslipHtml(cleanPayslip({ number: "PS-1", period: "2026-12", employee: { name: "N" }, gross: 5000 }), cleanCompany({ name: "MiraiStack" }, paperLook(null, null, true)));
    expect(slip).toContain(BRAND.night);
    expect(slip).toContain(MIRAISTACK_LOGO.slice(0, 60));
  });
});
