import { NextResponse } from "next/server"
import { getAdminSession } from "@/lib/auth"
import { getDb, type UserDoc, type UserSecurityDoc } from "@/lib/mongodb"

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

    const [users, totalMatching, totalUsers, allSecurity, allUserNames] =
      await Promise.all([
        usersCol
          .find(query)
          .sort({ createdAt: -1 })
          .limit(100)
          .toArray(),
        usersCol.countDocuments(query),
        usersCol.countDocuments({}),
        db
          .collection<UserSecurityDoc>("user_security")
          .find(
            {},
            {
              projection: {
                _id: 1,
                lastRiskReason: 1,
                "deviceFingerprints.fpHash": 1,
              },
            }
          )
          .toArray(),
        usersCol.find({}, { projection: { _id: 1, username: 1 } }).toArray(),
      ])

    const usernameById = new Map(allUserNames.map((u) => [u._id, u.username]))
    const reasonByUserId = new Map(
      allSecurity.map((s) => [s._id, s.lastRiskReason || null])
    )

    // Group accounts sharing any device fingerprint into connected clusters
    const fpToUsers = new Map<string, string[]>()
    const userToFps = new Map<string, string[]>()
    for (const sec of allSecurity) {
      const fps = Array.from(
        new Set(
          (sec.deviceFingerprints || []).map((f) => f.fpHash).filter(Boolean)
        )
      )
      userToFps.set(sec._id, fps)
      for (const fp of fps) {
        const list = fpToUsers.get(fp)
        if (list) list.push(sec._id)
        else fpToUsers.set(fp, [sec._id])
      }
    }

    const visited = new Set<string>()
    const clusterInfoByUserId = new Map<
      string,
      {
        clusterId: string
        clusterFp: string
        clusterSize: number
        sharedUsernames: string[]
      }
    >()
    let clusterSeq = 1

    for (const sec of allSecurity) {
      if (visited.has(sec._id)) continue
      const component: string[] = []
      const sharedFpVotes = new Map<string, number>()
      const queue: string[] = [sec._id]
      visited.add(sec._id)

      while (queue.length > 0) {
        const cur = queue.shift()!
        component.push(cur)
        for (const fp of userToFps.get(cur) || []) {
          const peers = fpToUsers.get(fp) || []
          if (peers.length >= 2) {
            sharedFpVotes.set(fp, peers.length)
          }
          for (const peerId of peers) {
            if (!visited.has(peerId)) {
              visited.add(peerId)
              queue.push(peerId)
            }
          }
        }
      }

      if (component.length >= 2) {
        const clusterId = `cluster-${clusterSeq++}`
        let topFp = ""
        let topCount = 0
        for (const [fp, cnt] of sharedFpVotes.entries()) {
          if (cnt > topCount) {
            topCount = cnt
            topFp = fp
          }
        }
        const clusterFp = topFp ? topFp.slice(0, 8) : "shared"
        for (const uid of component) {
          const sharedUsernames = component
            .filter((other) => other !== uid)
            .map((other) => usernameById.get(other))
            .filter((name): name is string => Boolean(name))
          clusterInfoByUserId.set(uid, {
            clusterId,
            clusterFp,
            clusterSize: component.length,
            sharedUsernames,
          })
        }
      }
    }

    return NextResponse.json({
      totalUsers,
      totalMatching,
      deviceClusterCount: clusterSeq - 1,
      users: users.map((u) => {
        const cluster = clusterInfoByUserId.get(u._id)
        return {
          id: u._id,
          username: u.username,
          email: u.email,
          status: u.status,
          balance: Number(u.balance || 0),
          totalEarned: Number(u.totalEarned || 0),
          totalWithdrawn: Number(u.totalWithdrawn || 0),
          riskScore: Number(u.riskScore || 0),
          lastRiskReason: reasonByUserId.get(u._id) ?? null,
          deviceClusterId: cluster?.clusterId ?? null,
          deviceClusterFp: cluster?.clusterFp ?? null,
          deviceClusterSize: cluster?.clusterSize ?? 1,
          sharedDeviceUsers: cluster?.sharedUsernames ?? [],
          lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
          createdAt: u.createdAt ? u.createdAt.toISOString() : null,
        }
      }),
    })
  } catch (err) {
    console.error("Admin users list error:", err)
    return NextResponse.json(
      { error: "Failed to load users list." },
      { status: 500 }
    )
  }
}
