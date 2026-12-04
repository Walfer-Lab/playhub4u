import nodemailer from "nodemailer"

interface SmtpConfig {
  host: string
  port: number
  secure: boolean
  user: string
  pass: string
}

function getSmtpConfig(): SmtpConfig | null {
  const host = process.env.SMTP_HOST?.trim()
  const user = process.env.SMTP_USER?.trim()
  const pass = process.env.SMTP_PASS?.trim()
  if (!host || !user || !pass) return null

  const parsedPort = Number(process.env.SMTP_PORT?.trim() || 465)
  const port = Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : 465

  return { host, port, secure: port === 465, user, pass }
}

export function isEmailConfigured(): boolean {
  return Boolean(getSmtpConfig() || process.env.RESEND_API_KEY?.trim())
}

function buildOtpMessage(otpCode: string) {
  return {
    subject: `${otpCode} is your playhub4u login code`,
    text: `Your playhub4u verification code is: ${otpCode}\n\nThis code expires in 10 minutes. Never share it with anyone.`,
    html: `
        <div style="background:#060913;color:#f8fafc;font-family:Arial,sans-serif;padding:32px 20px;">
          <div style="max-width:460px;margin:0 auto;background:#0d1424;border:1px solid rgba(251,191,36,0.25);border-radius:16px;padding:28px;">
            <div style="font-size:20px;font-weight:700;margin-bottom:16px;color:#f8fafc;">
              playhub<span style="color:#fbbf24;">4u</span>
            </div>
            <p style="font-size:14px;color:#cbd5e1;margin:0 0 18px;">
              Use the one-time code below to sign in to your account:
            </p>
            <div style="background:#060913;border:1px solid rgba(251,191,36,0.25);border-radius:12px;padding:18px;text-align:center;margin-bottom:18px;">
              <span style="font-size:32px;font-weight:800;letter-spacing:8px;color:#fbbf24;font-family:monospace;">
                ${otpCode}
              </span>
            </div>
            <p style="font-size:12px;color:#94a3b8;margin:0;">
              This code expires in <strong>10 minutes</strong> and can only be used once. If you did not request this, you can safely ignore this email.
            </p>
          </div>
        </div>
      `,
  }
}

export async function sendOtpEmail(toEmail: string, otpCode: string) {
  const message = buildOtpMessage(otpCode)
  const smtp = getSmtpConfig()

  if (smtp) {
    const transport = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: { user: smtp.user, pass: smtp.pass },
    })

    const from = process.env.SMTP_FROM?.trim() || smtp.user
    await transport.sendMail({
      from,
      to: toEmail,
      subject: message.subject,
      text: message.text,
      html: message.html,
    })
    return
  }

  const apiKey = process.env.RESEND_API_KEY?.trim()
  if (!apiKey) {
    throw new Error("No email sender is configured (set SMTP_* or RESEND_API_KEY)")
  }

  const from =
    process.env.RESEND_FROM?.trim() || "playhub4u <onboarding@resend.dev>"

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [toEmail],
      subject: message.subject,
      text: message.text,
      html: message.html,
    }),
  })

  if (!response.ok) {
    const errText = await response.text().catch(() => "")
    throw new Error(`Resend API error (${response.status}): ${errText}`)
  }
}
