import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

const FROM = "OrbitOS <security@mail.orbit-os.co.za>";

interface SendLoginCreatedEmailParams {
  email: string;
  name: string;
  workspaceName: string;
  creatorName: string;
  setupLink: string;
  loginUrl: string;
}

/*
 * Deliberately NOT a "use server" module: it takes the recipient and the
 * link, so as a client-callable endpoint it would send any URL from our
 * domain. Only `actions/invites` (createLoginAction) imports it, after
 * checking the caller is Internal Management in Admin Tools.
 */

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Tells someone an admin made them a login, with the link to choose their password. */
export async function sendLoginCreatedEmail({ email, name, workspaceName, creatorName, setupLink, loginUrl }: SendLoginCreatedEmailParams) {
  try {
    if (!process.env.RESEND_API_KEY) {
      console.warn("[Login Created]: RESEND_API_KEY not configured. Email will not be sent.");
      return { success: false, error: "Missing API key" };
    }
    const first = name.trim().split(/\s+/)[0] || "there";

    const { data, error } = await resend.emails.send({
      from: FROM,
      to: [email],
      subject: `Your OrbitOS login for ${workspaceName}`,
      html: `
        <div style="font-family: sans-serif; line-height: 1.5; color: #333;">
          <p>Hi ${esc(first)},</p>
          <p>${esc(creatorName)} made you an OrbitOS login for <strong>${esc(workspaceName)}</strong>. Your sign-in email is <strong>${esc(email)}</strong>.</p>
          <p>Choose your password to get started:</p>
          <div style="margin: 24px 0;">
            <a href="${setupLink}" style="background-color: #000; color: #fff; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">
              Choose my password
            </a>
          </div>
          <p style="font-size: 14px; color: #666;">
            This link works for 1 hour and only once. If it has run out, open
            <a href="${loginUrl}" style="color: #666;">${loginUrl}</a>, choose "Forgot password" and enter ${esc(email)}.
          </p>
          <p style="font-size: 14px; margin-top: 32px; color: #666;">
            Or copy and paste this link into your browser:<br />
            <a href="${setupLink}" style="color: #666; word-break: break-all;">${setupLink}</a>
          </p>
          <p style="font-size: 14px; margin-top: 24px; color: #999;">
            If you weren't expecting this, reply to let us know, or ask ${esc(creatorName)} about it.
          </p>
        </div>
      `,
      text: [
        `Hi ${first},`,
        "",
        `${creatorName} made you an OrbitOS login for ${workspaceName}. Your sign-in email is ${email}.`,
        "",
        "Choose your password to get started:",
        setupLink,
        "",
        `This link works for 1 hour and only once. If it has run out, open ${loginUrl}, choose "Forgot password" and enter ${email}.`,
      ].join("\n"),
      tags: [{ name: "mail_kind", value: "login_created" }],
    });

    if (error) {
      console.error("[Login Created Failure]:", error);
      return { success: false, error: error.message };
    }
    return { success: true, id: data?.id };
  } catch (err) {
    console.error("[Login Created Error]:", err);
    return { success: false, error: "Internal server error during email dispatch" };
  }
}
