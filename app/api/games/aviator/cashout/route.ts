import { NextResponse } from "next/server"
import { getSession, isSameOriginRequest } from "@/lib/auth"
import { manualCashoutAviator } from "@/lib/game-aviator"

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
  }

  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const res = await manualCashoutAviator({ userId: session.userId })
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status })
    }
    return NextResponse.json(res)
  } catch {
    return NextResponse.json({ error: "Cashout failed." }, { status: 500 })
  }
}
