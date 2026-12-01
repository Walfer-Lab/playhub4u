import crypto from "crypto"
import { cookies } from "next/headers"

const COOKIE_NAME = "playhub_session"
const DEV_FALLBACK_SECRET = "playhub4u-dev-secret-change-in-production"

function getAuthSecret(): string {
  const configured = process.env.AUTH_SECRET?.trim()
  if (configured && configured.length >= 24) {
    return configured
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "AUTH_SECRET must be set (minimum 24 characters) in production."
    )
  }
  return configured || DEV_FALLBACK_SECRET
}

export interface SessionPayload {
  userId: string
  username: string
  exp?: number
}

function sign(data: string): string {
  return crypto.createHmac("sha256", getAuthSecret()).update(data).digest("hex")
}

export function signPayload<T extends object>(payload: T): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url")
  const signature = sign(encoded)
  return `${encoded}.${signature}`
}

export function verifySignedPayload<T>(token: string): T | null {
  const parts = token.split(".")
  if (parts.length !== 2) return null
  const [encoded, signature] = parts
  const expected = sign(encoded)
  const sigBuf = Buffer.from(signature)
  const expBuf = Buffer.from(expected)
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null
  }
  try {
    return JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as T
  } catch {
    return null
  }
}

export function createSessionToken(payload: SessionPayload): string {
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000
  return signPayload({
    ...payload,
    exp: payload.exp ?? Date.now() + thirtyDaysMs,
  })
}

export function verifySessionToken(token: string): SessionPayload | null {
  const payload = verifySignedPayload<SessionPayload>(token)
  if (!payload) return null
  if (typeof payload.exp === "number" && payload.exp < Date.now()) {
    return null
  }
  return payload
}

export function hashOtpCode(email: string, otp: string): string {
  return crypto
    .createHmac("sha256", getAuthSecret())
    .update(`otp:${email.trim().toLowerCase()}:${otp.trim()}`)
    .digest("hex")
}

export function verifyOtpHash(
  email: string,
  otp: string,
  storedHash: string
): boolean {
  const candidate = Buffer.from(hashOtpCode(email, otp), "utf8")
  const expected = Buffer.from(storedHash.trim(), "utf8")
  if (candidate.length === 0 || candidate.length !== expected.length) {
    return false
  }
  return crypto.timingSafeEqual(candidate, expected)
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(COOKIE_NAME)?.value
  if (!token) return null
  return verifySessionToken(token)
}

export const SESSION_COOKIE_NAME = COOKIE_NAME
