import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

export function middleware(req: NextRequest) {
  const token = req.cookies.get("playhub_session")?.value
  const { pathname } = req.nextUrl

  if (token && (pathname === "/login" || pathname === "/")) {
    return NextResponse.redirect(new URL("/home", req.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/", "/login"],
}
