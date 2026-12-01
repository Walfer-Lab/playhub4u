import nodemailer from "nodemailer"

export function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim())
}

export async function sendOtpEmail(toEmail: string, otpCode: string) {
  const user = process.env.SMTP_USER?.trim()
  const pass = process.env.SMTP_PASS?.trim()

  if (!user || !pass) {
    throw new Error("SMTP_USER and SMTP_PASS are not configured in .env")
  }

  const host = process.env.SMTP_HOST?.trim() || "smtp.gmail.com"
  const port = Number(process.env.SMTP_PORT || 465)
  const from = process.env.SMTP_FROM?.trim() || `"playhub4u" <${user}>`

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: {
      user,
      pass,
    },
  })

  await transporter.sendMail({
    from,
    to: toEmail,
    subject: `${otpCode} is your playhub4u login code`,
    text: `Your playhub4u verification code is: ${otpCode}\n\nThis code expires in 10 minutes. Never share it with anyone.`,
    html: `
      <div style="background:#0B0F17;color:#f8fafc;font-family:Arial,sans-serif;padding:32px 20px;">
        <div style="max-width:460px;margin:0 auto;background:#111827;border:1px solid #1E293B;border-radius:16px;padding:28px;">
          <div style="font-size:20px;font-weight:700;margin-bottom:16px;color:#f8fafc;">
            playhub<span style="color:#818cf8;">4u</span>
          </div>
          <p style="font-size:14px;color:#cbd5e1;margin:0 0 18px;">
            Use the one-time code below to sign in to your account:
          </p>
          <div style="background:#0B0F17;border:1px solid #1E293B;border-radius:12px;padding:18px;text-align:center;margin-bottom:18px;">
            <span style="font-size:32px;font-weight:800;letter-spacing:8px;color:#818cf8;font-family:monospace;">
              ${otpCode}
            </span>
          </div>
          <p style="font-size:12px;color:#94a3b8;margin:0;">
            This code expires in <strong>10 minutes</strong> and can only be used once. If you did not request this, you can safely ignore this email.
          </p>
        </div>
      </div>
    `,
  })
}
