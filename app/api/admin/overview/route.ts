import { NextResponse } from "next/server"
import { getAdminSession } from "@/lib/auth"
import { decryptSecret } from "@/lib/crypto-vault"
import { getDb, type UserDoc, type WithdrawalDoc } from "@/lib/mongodb"

export async function GET() {
  const ok = await getAdminSession()
  if (!ok) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const db = await getDb()
    const [withdrawals, totalUsers] = await Promise.all([
      db
        .collection<WithdrawalDoc>("withdrawals")
        .find({})
        .sort({ createdAt: -1 })
        .limit(80)
        .toArray(),
      db.collection<UserDoc>("users").countDocuments({}),
    ])

    const userIds = Array.from(new Set(withdrawals.map((w) => w.userId)))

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
      totalUsers,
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
