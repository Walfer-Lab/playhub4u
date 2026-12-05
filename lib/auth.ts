import crypto from "crypto"
import { cookies } from "next/headers"

const COOKIE_NAME = "playhub_session"
export const ADMIN_COOKIE_NAME = "playhub_admin_session"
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

export interface AdminSessionPayload {
  role: "admin"
  exp: number
}

function sign(data: string): string {
  return crypto.createHmac("sha256", getAuthSecret()).update(data).digest("hex")
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8")
  const bufB = Buffer.from(b, "utf8")
  if (bufA.length === 0 || bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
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
  if (!timingSafeStringEqual(signature, expected)) {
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

export function createAdminSessionToken(): string {
  const twelveHoursMs = 12 * 60 * 60 * 1000
  return signPayload<AdminSessionPayload>({
    role: "admin",
    exp: Date.now() + twelveHoursMs,
  })
}

export async function getAdminSession(): Promise<boolean> {
  const adminSecret = process.env.ADMIN_SECRET?.trim()
  if (!adminSecret || adminSecret.length < 16) return false

  const cookieStore = await cookies()
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value
  if (!token) return false

  const payload = verifySignedPayload<AdminSessionPayload>(token)
  if (!payload || payload.role !== "admin") return false
  if (typeof payload.exp !== "number" || payload.exp < Date.now()) return false
  return true
}

/**
 * Defense-in-depth CSRF / cross-origin guard for mutating endpoints.
 */
export function isSameOriginRequest(req: Request): boolean {
  const fetchSite = req.headers.get("sec-fetch-site")
  if (fetchSite === "cross-site") return false

  const origin = req.headers.get("origin")
  if (!origin) return true

  try {
    const originHost = new URL(origin).host.toLowerCase()
    const host = (
      req.headers.get("x-forwarded-host") ||
      req.headers.get("host") ||
      ""
    ).toLowerCase()
    return Boolean(host) && originHost === host
  } catch {
    return false
  }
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
  return timingSafeStringEqual(hashOtpCode(email, otp), storedHash.trim())
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(COOKIE_NAME)?.value
  if (!token) return null
  return verifySessionToken(token)
}

export const SESSION_COOKIE_NAME = COOKIE_NAME
export const GUEST_SUPPORT_COOKIE_NAME = "playhub_guest_support"

export interface GuestSupportPayload {
  guestId: string
  email: string
  exp: number
}

export function createGuestSupportToken(input: {
  guestId: string
  email: string
}): string {
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000
  return signPayload<GuestSupportPayload>({
    guestId: input.guestId,
    email: input.email.trim().toLowerCase(),
    exp: Date.now() + sevenDaysMs,
  })
}

export async function getGuestSupportSession(): Promise<GuestSupportPayload | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(GUEST_SUPPORT_COOKIE_NAME)?.value
  if (!token) return null

  const payload = verifySignedPayload<GuestSupportPayload>(token)
  if (!payload) return null
  if (
    typeof payload.guestId !== "string" ||
    !payload.guestId.startsWith("guest:") ||
    typeof payload.email !== "string" ||
    !payload.email
  ) {
    return null
  }
  if (typeof payload.exp !== "number" || payload.exp < Date.now()) {
    return null
  }
  return payload
}
