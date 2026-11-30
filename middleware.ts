import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

/**
 * Global site lock.
 * Locked by default while maintenance is active.
 * To unlock: set MAINTENANCE_MODE=false in Vercel/env and redeploy,
 * or change this to `false` and push.
 */
const MAINTENANCE_MODE = process.env.MAINTENANCE_MODE !== "false"

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  if (MAINTENANCE_MODE) {
    if (pathname === "/maintenance") {
      return NextResponse.next()
    }

    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Site is currently under maintenance. Please try again later." },
        { status: 503 }
      )
    }

    return NextResponse.redirect(new URL("/maintenance", req.url))
  }

  if (pathname === "/maintenance") {
    return NextResponse.redirect(new URL("/home", req.url))
  }

  const token = req.cookies.get("playhub_session")?.value
  if (token && (pathname === "/login" || pathname === "/")) {
    return NextResponse.redirect(new URL("/home", req.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
}
