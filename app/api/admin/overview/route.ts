import { NextResponse } from "next/server"
import { getAdminSession } from "@/lib/auth"
import { decryptSecret } from "@/lib/crypto-vault"
import {
  type AffiliateOfferDoc,
  getDb,
  type OfferClickDoc,
  type UserDoc,
  type WithdrawalDoc,
} from "@/lib/mongodb"

export async function GET() {
  const ok = await getAdminSession()
  if (!ok) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const db = await getDb()
    const [offers, clicks, withdrawals] = await Promise.all([
      db
        .collection<AffiliateOfferDoc>("affiliate_offers")
        .find({})
        .sort({ createdAt: -1 })
        .limit(50)
        .toArray(),
      db
        .collection<OfferClickDoc>("offer_clicks")
        .find({})
        .sort({ updatedAt: -1 })
        .limit(80)
        .toArray(),
      db
        .collection<WithdrawalDoc>("withdrawals")
        .find({})
        .sort({ createdAt: -1 })
        .limit(80)
        .toArray(),
    ])

    const userIds = Array.from(
      new Set([
        ...clicks.map((c) => c.userId),
        ...withdrawals.map((w) => w.userId),
      ])
    )

    const userDocs =
      userIds.length > 0
        ? await db
            .collection<UserDoc>("users")
            .find(
              { _id: { $in: userIds } },
              {
                projection: {
                  _id: 1,
                  username: 1,
                  status: 1,
                  riskScore: 1,
                },
              }
            )
            .toArray()
        : []

    const userMap = new Map(userDocs.map((u) => [u._id, u]))

    return NextResponse.json({
      offers: offers.map((o) => ({
        id: o._id,
        title: o.title,
        network: o.network,
        category: o.category,
        description: o.description,
        steps: o.steps,
        trackingUrlTemplate: o.trackingUrlTemplate,
        grossPayoutInr: Number(o.grossPayoutInr),
        userRewardInr: Number(o.userRewardInr),
        verificationTime: o.verificationTime,
        isActive: Boolean(o.isActive),
        createdAt: o.createdAt.toISOString(),
      })),
      conversions: clicks.map((c) => {
        const u = userMap.get(c.userId)
        return {
          id: c._id,
          clickId: c.clickId,
          userId: c.userId,
          username: u?.username || "unknown",
          userStatus: u?.status || "active",
          userRiskScore: Number(u?.riskScore || 0),
          offerTitle: c.offerTitle,
          network: c.network,
          grossPayoutInr: Number(c.grossPayoutInr),
          expectedRewardInr: Number(c.expectedRewardInr),
          creditedAmountInr: Number(c.creditedAmountInr || 0),
          status: c.status,
          userProofRef: c.userProofRef,
          externalTxId: c.externalTxId,
          rejectionReason: c.rejectionReason,
          createdAt: c.createdAt.toISOString(),
          updatedAt: c.updatedAt.toISOString(),
        }
      }),
      withdrawals: withdrawals.map((w) => {
        const u = userMap.get(w.userId)
        let upiDecrypted = w.upiIdMasked
        try {
          upiDecrypted = decryptSecret(w.upiIdEncrypted)
        } catch {
          // Keep masked if key mismatch
        }
        return {
          id: w._id,
          userId: w.userId,
          username: u?.username || "unknown",
          userStatus: u?.status || "active",
          userRiskScore: Number(u?.riskScore || 0),
          amountInr: Number(w.amountInr),
          upiId: upiDecrypted,
          upiMasked: w.upiIdMasked,
          status: w.status,
          riskFlagged: Boolean(w.riskFlagged),
          utrNumber: w.utrNumber,
          createdAt: w.createdAt.toISOString(),
        }
      }),
    })
  } catch (err) {
    console.error("Admin overview error:", err)
    return NextResponse.json(
      { error: "Failed to load admin overview." },
      { status: 500 }
    )
  }
}
