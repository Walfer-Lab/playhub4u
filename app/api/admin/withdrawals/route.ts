import { NextResponse } from "next/server"
import { getAdminSession, isSameOriginRequest } from "@/lib/auth"
import { settleWithdrawal } from "@/lib/db-ops"

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
  }
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const body = await req.json()
    const withdrawalId = String(body.withdrawalId || "").trim()
    const action = String(body.action || "").trim()
    const utrNumber = String(body.utrNumber || "").trim().slice(0, 64)

    if (!withdrawalId || (action !== "paid" && action !== "rejected")) {
      return NextResponse.json({ error: "Invalid payload." }, { status: 400 })
    }

    if (action === "paid" && utrNumber.length < 4) {
      return NextResponse.json(
        { error: "Enter a valid UTR / UPI reference number (min 4 chars)." },
        { status: 400 }
      )
    }

    const result = await settleWithdrawal({
      withdrawalId,
      action,
      utrNumber,
    })

    if (!result.ok) {
      return NextResponse.json(
        { error: "Withdrawal not found or no longer pending." },
        { status: 400 }
      )
    }

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error("Admin settle withdrawal error:", err)
    return NextResponse.json(
      { error: "Could not settle withdrawal." },
      { status: 500 }
    )
  }
}
