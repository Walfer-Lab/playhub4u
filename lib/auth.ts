import crypto from "crypto"
import { cookies } from "next/headers"

const COOKIE_NAME = "playhub_session"
const SECRET =
  process.env.AUTH_SECRET || "playhub4u-dev-secret-change-in-production"

export interface SessionPayload {
  userId: string
  username: string
}

function sign(data: string): string {
  return crypto.createHmac("sha256", SECRET).update(data).digest("hex")
}

export function createSessionToken(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url")
  const signature = sign(encoded)
  return `${encoded}.${signature}`
}

export function verifySessionToken(token: string): SessionPayload | null {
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
    return JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"))
  } catch {
    return null
  }
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(COOKIE_NAME)?.value
  if (!token) return null
  return verifySessionToken(token)
}

export const SESSION_COOKIE_NAME = COOKIE_NAME
