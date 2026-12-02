import { NextResponse } from "next/server"
import { getSession, isSameOriginRequest } from "@/lib/auth"
import { getDb, type OfferClickDoc } from "@/lib/mongodb"

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
  }

  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const body = await req.json()
    const clickId = String(body.clickId || "").trim()
    const proofRef = String(body.proofRef || "").trim().slice(0, 64)

    if (!clickId || proofRef.length < 3) {
      return NextResponse.json(
        { error: "Enter a valid Order ID or reference (at least 3 characters)." },
        { status: 400 }
      )
    }

    const db = await getDb()
    const updated = await db
      .collection<OfferClickDoc>("offer_clicks")
      .findOneAndUpdate(
        {
          clickId,
          userId: session.userId,
          status: { $in: ["clicked", "pending_verification"] },
        },
        {
          $set: {
            userProofRef: proofRef,
            status: "pending_verification",
            updatedAt: new Date(),
          },
        },
        { returnDocument: "after" }
      )

    if (!updated) {
      return NextResponse.json(
        { error: "Task click not found or already verified." },
        { status: 404 }
      )
    }

    return NextResponse.json({
      ok: true,
      click: {
        clickId: updated.clickId,
        status: updated.status,
        userProofRef: updated.userProofRef,
      },
    })
  } catch {
    return NextResponse.json(
      { error: "Could not submit verification proof." },
      { status: 500 }
    )
  }
}
