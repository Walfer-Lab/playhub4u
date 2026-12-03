import { NextResponse } from "next/server"
import { getAdminSession } from "@/lib/auth"
import { getDb, type UserDoc } from "@/lib/mongodb"

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

export async function GET(req: Request) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const url = new URL(req.url)
    const q = (url.searchParams.get("q") || "").trim()
    const statusFilter = (url.searchParams.get("status") || "all").trim()

    const query: Record<string, unknown> = {}
    if (
      statusFilter === "active" ||
      statusFilter === "flagged" ||
      statusFilter === "suspended"
    ) {
      query.status = statusFilter
    }

    if (q.length > 0) {
      const safe = escapeRegex(q)
      query.$or = [
        { username: { $regex: safe, $options: "i" } },
        { email: { $regex: safe, $options: "i" } },
        { _id: q },
      ]
    }

    const db = await getDb()
    const usersCol = db.collection<UserDoc>("users")

    const [users, totalMatching, totalUsers] = await Promise.all([
      usersCol
        .find(query)
        .sort({ createdAt: -1 })
        .limit(100)
        .toArray(),
      usersCol.countDocuments(query),
      usersCol.countDocuments({}),
    ])

    return NextResponse.json({
      totalUsers,
      totalMatching,
      users: users.map((u) => ({
        id: u._id,
        username: u.username,
        email: u.email,
        status: u.status,
        balance: Number(u.balance || 0),
        totalEarned: Number(u.totalEarned || 0),
        totalWithdrawn: Number(u.totalWithdrawn || 0),
        riskScore: Number(u.riskScore || 0),
        lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
        createdAt: u.createdAt ? u.createdAt.toISOString() : null,
      })),
    })
  } catch (err) {
    console.error("Admin users list error:", err)
    return NextResponse.json(
      { error: "Failed to load users list." },
      { status: 500 }
    )
  }
}
