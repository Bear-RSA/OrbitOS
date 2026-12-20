import { describe, expect, it } from "vitest";
import { DEFAULT_MAIL_HOST, appPasswordHelp, isMailHost, mailHostOf, providerName, smtpOptions } from "./mail-hosts";

describe("mail hosts", () => {
  it("knows Zoho, Gmail and Microsoft 365, and nothing else", () => {
    expect(isMailHost("smtppro.zoho.com")).toBe(true);
    expect(isMailHost("smtp.gmail.com")).toBe(true);
    expect(isMailHost("smtp.office365.com")).toBe(true);
    expect(isMailHost("evil.example.com")).toBe(false);
  });
  it("treats an unknown host as the default", () => {
    expect(mailHostOf("evil.example.com").host).toBe(DEFAULT_MAIL_HOST);
    expect(mailHostOf(undefined).host).toBe(DEFAULT_MAIL_HOST);
  });
  it("uses implicit TLS on 465 and required STARTTLS on 587", () => {
    expect(smtpOptions("smtp.gmail.com", "a", "b")).toMatchObject({ port: 465, secure: true });
    expect(smtpOptions("smtp.gmail.com", "a", "b")).not.toHaveProperty("requireTLS");
    expect(smtpOptions("smtp.office365.com", "a", "b")).toMatchObject({ port: 587, secure: false, requireTLS: true });
  });
  it("names the provider and where to get an app password", () => {
    expect(providerName("smtp.gmail.com")).toBe("Google");
    expect(appPasswordHelp("smtp.gmail.com")).toMatch(/2-Step Verification/);
    expect(appPasswordHelp("smtp.office365.com")).toMatch(/SMTP AUTH/);
  });
});
