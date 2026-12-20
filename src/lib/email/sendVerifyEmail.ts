import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

const FROM = "OrbitOS <security@mail.orbit-os.co.za>";

/*
 * Deliberately NOT a "use server" module: it takes the recipient and the
 * link, so as a client-callable endpoint it would send any URL from our
 * domain. Only `actions/verify-email` imports it, for the signed-in
 * caller's own address.
 */

/** Asks a new sign-up to confirm their email before their workspace opens. */
export async function sendVerifyEmail({ email, verifyLink }: { email: string; verifyLink: string }) {
  try {
    if (!process.env.RESEND_API_KEY) {
      console.warn("[Verify Email]: RESEND_API_KEY not configured. Email will not be sent.");
      return { success: false, error: "Missing API key" };
    }

    const { data, error } = await resend.emails.send({
      from: FROM,
      to: [email],
      subject: "Confirm your email for OrbitOS",
      html: `
        <div style="font-family: sans-serif; line-height: 1.5; color: #333;">
          <p>Hi,</p>
          <p>Confirm this is your email address to finish setting up your OrbitOS workspace.</p>
          <div style="margin: 24px 0;">
            <a href="${verifyLink}" style="background-color: #000; color: #fff; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">
              Confirm my email
            </a>
          </div>
          <p style="font-size: 14px; margin-top: 32px; color: #666;">
            Or copy and paste this link into your browser:<br />
            <a href="${verifyLink}" style="color: #666; word-break: break-all;">${verifyLink}</a>
          </p>
          <p style="font-size: 14px; margin-top: 24px; color: #999;">
            If you didn't sign up for OrbitOS, you can ignore this email.
          </p>
        </div>
      `,
      text: [
        "Hi,",
        "",
        "Confirm this is your email address to finish setting up your OrbitOS workspace:",
        verifyLink,
        "",
        "If you didn't sign up for OrbitOS, you can ignore this email.",
      ].join("\n"),
      tags: [{ name: "mail_kind", value: "verify_email" }],
    });

    if (error) {
      console.error("[Verify Email Failure]:", error);
      return { success: false, error: error.message };
    }
    return { success: true, id: data?.id };
  } catch (err) {
    console.error("[Verify Email Error]:", err);
    return { success: false, error: "Internal server error during email dispatch" };
  }
}
