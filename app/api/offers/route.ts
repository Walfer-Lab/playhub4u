import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import {
  type AffiliateOfferDoc,
  getDb,
  type OfferClickDoc,
} from "@/lib/mongodb"

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const db = await getDb()
    const [offers, clicks] = await Promise.all([
      db
        .collection<AffiliateOfferDoc>("affiliate_offers")
        .find({ isActive: true })
        .sort({ createdAt: -1 })
        .limit(30)
        .toArray(),
      db
        .collection<OfferClickDoc>("offer_clicks")
        .find({ userId: session.userId })
        .sort({ createdAt: -1 })
        .limit(30)
        .toArray(),
    ])

    return NextResponse.json({
      offers: offers.map((o) => ({
        id: o._id,
        title: o.title,
        network: o.network,
        category: o.category,
        description: o.description,
        steps: o.steps,
        userRewardInr: Number(o.userRewardInr),
        verificationTime: o.verificationTime,
      })),
      clicks: clicks.map((c) => ({
        id: c._id,
        clickId: c.clickId,
        offerId: c.offerId,
        offerTitle: c.offerTitle,
        network: c.network,
        expectedRewardInr: Number(c.expectedRewardInr),
        creditedAmountInr: Number(c.creditedAmountInr || 0),
        status: c.status,
        userProofRef: c.userProofRef,
        rejectionReason: c.rejectionReason,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      })),
    })
  } catch (err) {
    console.error("Offers fetch error:", err)
    return NextResponse.json(
      { error: "Unable to load offers right now." },
      { status: 500 }
    )
  }
}
