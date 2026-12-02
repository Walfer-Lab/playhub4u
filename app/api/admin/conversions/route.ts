import { NextResponse } from "next/server"
import { getAdminSession, isSameOriginRequest } from "@/lib/auth"
import { approveAffiliateClickConversion } from "@/lib/db-ops"
import { getDb, type OfferClickDoc } from "@/lib/mongodb"

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
  }
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const body = await req.json()
    const clickId = String(body.clickId || "").trim()
    const action = String(body.action || "").trim()
    const externalTxId = String(body.externalTxId || `manual:${clickId}`).trim()
    const grossInr =
      body.grossInr !== undefined ? Number(body.grossInr) : undefined
    const reason = String(
      body.reason || "Conversion not confirmed by affiliate network."
    )
      .trim()
      .slice(0, 140)

    if (!clickId || (action !== "approve" && action !== "reject")) {
      return NextResponse.json({ error: "Invalid payload." }, { status: 400 })
    }

    if (action === "approve") {
      const result = await approveAffiliateClickConversion({
        clickId,
        externalTxId,
        grossInr: Number.isFinite(grossInr) ? grossInr : undefined,
      })
      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: 400 })
      }
      return NextResponse.json({
        ok: true,
        creditedAmountInr: result.creditedAmountInr,
      })
    }

    const db = await getDb()
    const updated = await db
      .collection<OfferClickDoc>("offer_clicks")
      .findOneAndUpdate(
        {
          clickId,
          status: { $in: ["clicked", "pending_verification"] },
        },
        {
          $set: {
            status: "rejected",
            rejectionReason: reason,
            updatedAt: new Date(),
          },
        },
        { returnDocument: "after" }
      )

    if (!updated) {
      return NextResponse.json(
        { error: "Click not found or already finalized." },
        { status: 404 }
      )
    }

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error("Admin conversion action error:", err)
    return NextResponse.json(
      { error: "Failed to process conversion." },
      { status: 500 }
    )
  }
}
