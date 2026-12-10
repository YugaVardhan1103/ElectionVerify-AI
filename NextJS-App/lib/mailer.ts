import nodemailer from "nodemailer";

function getTransporter() {
  const user = (process.env.SMTP_USER || "").trim();
  const pass = (process.env.SMTP_PASS || "").trim();
  if (!user || !pass) {
    return null;
  }

  const host = (process.env.SMTP_HOST || "").trim();
  const port = Number(process.env.SMTP_PORT) || 587;
  const secure =
    process.env.SMTP_SECURE !== undefined
      ? process.env.SMTP_SECURE === "true"
      : port === 465;

  if (!host && user.toLowerCase().endsWith("@gmail.com")) {
    return nodemailer.createTransport({
      service: "gmail",
      auth: { user, pass },
    });
  }

  return nodemailer.createTransport({
    host: host || "smtp.gmail.com",
    port,
    secure,
    auth: { user, pass },
  });
}

export async function sendPasswordResetEmail({
  to,
  name,
  resetUrl,
}: {
  to: string;
  name?: string | null;
  resetUrl: string;
}): Promise<{ sent: boolean; configured: boolean }> {
  const transporter = getTransporter();
  if (!transporter) {
    console.warn(`[Mailer] SMTP not configured. Password reset link for ${to}: ${resetUrl}`);
    return { sent: false, configured: false };
  }

  const from =
    (process.env.SMTP_FROM || "").trim() ||
    `ElectionVerify AI <${process.env.SMTP_USER!.trim()}>`;

  const displayName = name || "there";

  await transporter.sendMail({
    from,
    to,
    subject: "Reset your ElectionVerify AI password",
    text: `Hi ${displayName},\n\nWe received a request to reset your ElectionVerify AI password.\n\nOpen this link to choose a new password (valid for 1 hour):\n${resetUrl}\n\nIf you did not request this, you can safely ignore this email.\n`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
        <h2 style="margin: 0 0 12px; color: #1d4ed8;">Reset your ElectionVerify AI password</h2>
        <p style="margin: 0 0 16px; line-height: 1.5;">Hi ${displayName},</p>
        <p style="margin: 0 0 20px; line-height: 1.5;">
          We received a request to reset your password. Click the button below to set a new password (this link expires in 1 hour):
        </p>
        <p style="margin: 0 0 24px;">
          <a href="${resetUrl}" style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; font-weight: 600; padding: 12px 20px; border-radius: 8px;">
            Reset Password
          </a>
        </p>
        <p style="margin: 0 0 8px; font-size: 12px; color: #475569;">
          Or copy and paste this link into your browser:
        </p>
        <p style="margin: 0 0 20px; font-size: 12px; word-break: break-all; color: #2563eb;">
          ${resetUrl}
        </p>
        <p style="margin: 0; font-size: 12px; color: #64748b;">
          If you did not request a password reset, you can safely ignore this email.
        </p>
      </div>
    `,
  });

  return { sent: true, configured: true };
}
