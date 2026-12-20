import { Resend } from "resend";

import type { TrialNotice } from "@/lib/billing/trial";
import { SALES_EMAIL } from "@/lib/billing/checkout";

const resend = new Resend(process.env.RESEND_API_KEY);

const FROM = "OrbitOS <billing@mail.orbit-os.co.za>";

interface SendTrialEmailParams {
  to: string;
  name: string;
  workspaceName: string;
  planName: string;
  notice: TrialNotice;
  /** e.g. "Friday 2 January". */
  endDate: string;
  freeLimits: string;
  billingUrl: string;
  pricingUrl: string;
}

/*
 * Not a "use server" module: only the trial-reminders cron imports it,
 * behind CRON_SECRET, so the recipient and links are never the caller's.
 */

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Tells a workspace owner their trial ends soon, or has ended, and how to keep the plan. */
export async function sendTrialEmail(p: SendTrialEmailParams) {
  try {
    if (!process.env.RESEND_API_KEY) return { success: false, error: "Missing API key" };
    const first = p.name.trim().split(/\s+/)[0] || "there";
    const soon = p.notice === "soon";
    const subject = soon
      ? `Your OrbitOS ${p.planName} trial ends on ${p.endDate}`
      : `Your OrbitOS ${p.planName} trial has ended`;
    const lead = soon
      ? `The ${p.planName} trial for ${p.workspaceName} ends on ${p.endDate}. After that the workspace moves to the Free plan: ${p.freeLimits}.`
      : `The ${p.planName} trial for ${p.workspaceName} ended on ${p.endDate}, so the workspace is on the Free plan now: ${p.freeLimits}. Nothing has been deleted.`;
    const ask = soon
      ? "To keep everything working, choose a plan in Admin Tools, under Billing. Your data stays exactly as it is."
      : "Choose a plan in Admin Tools, under Billing, and everything opens again as it was.";

    const { data, error } = await resend.emails.send({
      from: FROM,
      to: [p.to],
      replyTo: SALES_EMAIL,
      subject,
      html: `
        <div style="font-family: sans-serif; line-height: 1.5; color: #333;">
          <p>Hi ${esc(first)},</p>
          <p>${esc(lead)}</p>
          <p>${esc(ask)}</p>
          <div style="margin: 24px 0;">
            <a href="${p.billingUrl}" style="background-color: #000; color: #fff; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">
              Choose a plan
            </a>
          </div>
          <p style="font-size: 14px; color: #666;">Compare the plans: <a href="${p.pricingUrl}" style="color: #666;">${p.pricingUrl}</a></p>
          <p style="font-size: 14px; color: #999;">Questions? Reply to this email.</p>
        </div>
      `,
      text: [`Hi ${first},`, "", lead, "", ask, "", `Choose a plan: ${p.billingUrl}`, `Compare the plans: ${p.pricingUrl}`].join("\n"),
      tags: [{ name: "mail_kind", value: soon ? "trial_ending" : "trial_ended" }],
    });
    if (error) {
      console.error("[Trial Email Failure]:", error);
      return { success: false, error: error.message };
    }
    return { success: true, id: data?.id };
  } catch (err) {
    console.error("[Trial Email Error]:", err);
    return { success: false, error: "Internal server error during email dispatch" };
  }
}
