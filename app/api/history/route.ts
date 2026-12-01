import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { getDb, type LedgerEntryDoc, type UserDoc } from "@/lib/mongodb"

export async function GET(req: Request) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const url = new URL(req.url)
  const directionFilter = url.searchParams.get("direction")
  const sourceFilter = url.searchParams.get("source")

  const query: Record<string, unknown> = { userId: session.userId }
  if (directionFilter === "CREDIT" || directionFilter === "DEBIT") {
    query.direction = directionFilter
  }
  if (sourceFilter && sourceFilter !== "all") {
    query.source = sourceFilter
  }

  const db = await getDb()
  const [user, entries, totals] = await Promise.all([
    db
      .collection<UserDoc>("users")
      .findOne(
        { _id: session.userId },
        {
          projection: {
            balance: 1,
            totalEarned: 1,
            status: 1,
            riskScore: 1,
          },
        }
      ),
    db
      .collection<LedgerEntryDoc>("ledger_entries")
      .find(query)
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray(),
    db
      .collection<LedgerEntryDoc>("ledger_entries")
      .aggregate<{ _id: string; total: number }>([
        { $match: { userId: session.userId } },
        { $group: { _id: "$direction", total: { $sum: "$amountInr" } } },
      ])
      .toArray(),
  ])

  const creditTotal = totals.find((t) => t._id === "CREDIT")?.total || 0
  const debitTotal = totals.find((t) => t._id === "DEBIT")?.total || 0

  return NextResponse.json({
    summary: {
      currentBalance: Number(user?.balance || 0),
      totalCredited: Math.round(creditTotal * 100) / 100,
      totalDebited: Math.round(debitTotal * 100) / 100,
      accountStatus: user?.status || "active",
    },
    entries: entries.map((e) => ({
      id: e._id,
      direction: e.direction,
      source: e.source,
      externalTxId: e.externalTxId,
      description: e.description,
      amountInr: Number(e.amountInr),
      balanceBefore: Number(e.balanceBefore),
      balanceAfter: Number(e.balanceAfter),
      status: e.status,
      createdAt: e.createdAt.toISOString(),
    })),
  })
}
