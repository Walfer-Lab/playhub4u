import { NextResponse } from "next/server"
import { getAdminSession } from "@/lib/auth"
import { getDb, type UserDoc, type UserSecurityDoc } from "@/lib/mongodb"

const DEFAULT_PAGE_LIMIT = 20
const MAX_PAGE_LIMIT = 50

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

interface AdminUserClusterMeta {
  clusterId: string
  clusterFp: string
  clusterSize: number
}

function serializeAdminUser(
  u: UserDoc,
  reasonByUserId: Map<string, string | null>,
  cluster: AdminUserClusterMeta | undefined,
  sharedUsernames: string[]
) {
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
    sharedDeviceUsers: sharedUsernames,
    lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
    createdAt: u.createdAt ? u.createdAt.toISOString() : null,
  }
}

export async function GET(req: Request) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const url = new URL(req.url)
    const q = (url.searchParams.get("q") || "").trim()
    const statusFilter = (url.searchParams.get("status") || "all").trim()
    const clubDevices = url.searchParams.get("clubDevices") !== "0"

    const rawPage = Number.parseInt(url.searchParams.get("page") || "1", 10)
    const requestedPage = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1

    const rawLimit = Number.parseInt(
      url.searchParams.get("limit") || String(DEFAULT_PAGE_LIMIT),
      10
    )
    const limit = Number.isFinite(rawLimit)
      ? Math.min(MAX_PAGE_LIMIT, Math.max(1, rawLimit))
      : DEFAULT_PAGE_LIMIT

    const baseQuery: Record<string, unknown> = {}
    if (
      statusFilter === "active" ||
      statusFilter === "flagged" ||
      statusFilter === "suspended"
    ) {
      baseQuery.status = statusFilter
    }

    if (q.length > 0) {
      const safe = escapeRegex(q)
      baseQuery.$or = [
        { username: { $regex: safe, $options: "i" } },
        { email: { $regex: safe, $options: "i" } },
        { _id: q },
      ]
    }

    const db = await getDb()
    const usersCol = db.collection<UserDoc>("users")
    const securityCol = db.collection<UserSecurityDoc>("user_security")

    if (!clubDevices) {
      const skip = (requestedPage - 1) * limit
      const [initialUsers, totalMatching, totalUsers] = await Promise.all([
        usersCol
          .find(baseQuery)
          .sort({ createdAt: -1, _id: -1 })
          .skip(skip)
          .limit(limit)
          .toArray(),
        usersCol.countDocuments(baseQuery),
        usersCol.countDocuments({}),
      ])

      const totalPages = Math.max(1, Math.ceil(totalMatching / limit))
      const effectivePage = Math.min(requestedPage, totalPages)
      const pageUsers =
        initialUsers.length === 0 &&
        totalMatching > 0 &&
        requestedPage > effectivePage
          ? await usersCol
              .find(baseQuery)
              .sort({ createdAt: -1, _id: -1 })
              .skip((effectivePage - 1) * limit)
              .limit(limit)
              .toArray()
          : initialUsers

      const pageIds = pageUsers.map((u) => u._id)
      const pageSecurity =
        pageIds.length > 0
          ? await securityCol
              .find(
                { _id: { $in: pageIds } },
                {
                  projection: {
                    _id: 1,
                    lastRiskReason: 1,
                    "deviceFingerprints.fpHash": 1,
                  },
                }
              )
              .toArray()
          : []

      const reasonByUserId = new Map(
        pageSecurity.map((s) => [s._id, s.lastRiskReason || null])
      )

      const pageFps = Array.from(
        new Set(
          pageSecurity.flatMap((s) =>
            (s.deviceFingerprints || []).map((f) => f.fpHash).filter(Boolean)
          )
        )
      )

      // Check shared device peers only for the fingerprints seen on this 20-user chunk.
      const peerSecs =
        pageFps.length > 0
          ? await securityCol
              .find(
                { "deviceFingerprints.fpHash": { $in: pageFps } },
                { projection: { _id: 1, "deviceFingerprints.fpHash": 1 } }
              )
              .limit(200)
              .toArray()
          : []

      const fpToUserIds = new Map<string, string[]>()
      for (const sec of peerSecs) {
        for (const f of sec.deviceFingerprints || []) {
          if (!f.fpHash) continue
          const arr = fpToUserIds.get(f.fpHash)
          if (arr) {
            if (!arr.includes(sec._id)) arr.push(sec._id)
          } else {
            fpToUserIds.set(f.fpHash, [sec._id])
          }
        }
      }

      const peerIdsNeeded = new Set<string>()
      const sharedPeerIdsByUser = new Map<string, Set<string>>()
      const topFpByUser = new Map<string, { fp: string; size: number }>()

      for (const sec of pageSecurity) {
        const peersForUser = new Set<string>()
        let bestFp = ""
        let bestSize = 1
        for (const f of sec.deviceFingerprints || []) {
          const list = fpToUserIds.get(f.fpHash) || []
          if (list.length >= 2) {
            if (list.length > bestSize) {
              bestSize = list.length
              bestFp = f.fpHash
            }
            for (const pid of list) {
              if (pid !== sec._id) {
                peersForUser.add(pid)
                peerIdsNeeded.add(pid)
              }
            }
          }
        }
        if (peersForUser.size > 0) {
          sharedPeerIdsByUser.set(sec._id, peersForUser)
          topFpByUser.set(sec._id, {
            fp: bestFp.slice(0, 8),
            size: bestSize,
          })
        }
      }

      const peerUserDocs =
        peerIdsNeeded.size > 0
          ? await usersCol
              .find(
                { _id: { $in: Array.from(peerIdsNeeded) } },
                { projection: { _id: 1, username: 1 } }
              )
              .toArray()
          : []
      const peerNameById = new Map(peerUserDocs.map((p) => [p._id, p.username]))

      return NextResponse.json({
        clubDevices: false,
        totalUsers,
        totalMatching,
        deviceClusterCount: 0,
        clusters: [],
        pagination: {
          page: effectivePage,
          limit,
          totalItems: totalMatching,
          totalPages,
          hasPrev: effectivePage > 1,
          hasNext: effectivePage < totalPages,
        },
        users: pageUsers.map((u) => {
          const fpMeta = topFpByUser.get(u._id)
          const sharedNames = Array.from(sharedPeerIdsByUser.get(u._id) || [])
            .map((pid) => peerNameById.get(pid))
            .filter((name): name is string => Boolean(name))
          return serializeAdminUser(
            u,
            reasonByUserId,
            fpMeta
              ? {
                  clusterId: fpMeta.fp,
                  clusterFp: fpMeta.fp,
                  clusterSize: fpMeta.size,
                }
              : undefined,
            sharedNames
          )
        }),
      })
    }

    // Clubbed-by-Device Mode:
    // 1. Aggregate ONLY shared device fingerprints (2+ users) without loading unique-device security docs.
    const [sharedFpGroups, totalUsers] = await Promise.all([
      securityCol
        .aggregate<{ _id: string; userIds: string[] }>([
          { $unwind: "$deviceFingerprints" },
          {
            $group: {
              _id: "$deviceFingerprints.fpHash",
              userIds: { $addToSet: "$_id" },
            },
          },
          { $match: { _id: { $ne: "" }, "userIds.1": { $exists: true } } },
        ])
        .toArray(),
      usersCol.countDocuments({}),
    ])

    const adj = new Map<string, Set<string>>()
    const fpVotes = new Map<string, { fp: string; size: number }>()
    for (const grp of sharedFpGroups) {
      const size = grp.userIds.length
      for (const uid of grp.userIds) {
        const curBest = fpVotes.get(uid)
        if (!curBest || size > curBest.size) {
          fpVotes.set(uid, { fp: grp._id.slice(0, 8), size })
        }
        let set = adj.get(uid)
        if (!set) {
          set = new Set()
          adj.set(uid, set)
        }
        for (const other of grp.userIds) {
          if (other !== uid) set.add(other)
        }
      }
    }

    const visited = new Set<string>()
    const clusterComponents: {
      clusterId: string
      clusterFp: string
      userIds: string[]
    }[] = []
    const clusterMetaByUserId = new Map<string, AdminUserClusterMeta>()
    let clusterSeq = 1

    for (const uid of adj.keys()) {
      if (visited.has(uid)) continue
      const component: string[] = []
      const queue = [uid]
      visited.add(uid)
      while (queue.length > 0) {
        const cur = queue.shift()!
        component.push(cur)
        for (const peer of adj.get(cur) || []) {
          if (!visited.has(peer)) {
            visited.add(peer)
            queue.push(peer)
          }
        }
      }

      if (component.length >= 2) {
        const clusterId = `cluster-${clusterSeq++}`
        let bestFp = "shared"
        let bestSize = component.length
        for (const memberId of component) {
          const vote = fpVotes.get(memberId)
          if (vote && vote.size >= bestSize) {
            bestSize = vote.size
            bestFp = vote.fp
          }
        }
        clusterComponents.push({
          clusterId,
          clusterFp: bestFp,
          userIds: component,
        })
        for (const memberId of component) {
          clusterMetaByUserId.set(memberId, {
            clusterId,
            clusterFp: bestFp,
            clusterSize: component.length,
          })
        }
      }
    }

    const allSharedIds = Array.from(clusterMetaByUserId.keys())
    const uniqueQuery: Record<string, unknown> =
      allSharedIds.length > 0
        ? { ...baseQuery, _id: { $nin: allSharedIds } }
        : { ...baseQuery }

    const skip = (requestedPage - 1) * limit

    const [totalUniqueMatching, initialUniqueUsers, totalMatching] =
      await Promise.all([
        usersCol.countDocuments(uniqueQuery),
        usersCol
          .find(uniqueQuery)
          .sort({ createdAt: -1, _id: -1 })
          .skip(skip)
          .limit(limit)
          .toArray(),
        usersCol.countDocuments(baseQuery),
      ])

    const totalPages = Math.max(1, Math.ceil(totalUniqueMatching / limit))
    const effectivePage = Math.min(requestedPage, totalPages)
    const uniquePageUsers =
      initialUniqueUsers.length === 0 &&
      totalUniqueMatching > 0 &&
      requestedPage > effectivePage
        ? await usersCol
            .find(uniqueQuery)
            .sort({ createdAt: -1, _id: -1 })
            .skip((effectivePage - 1) * limit)
            .limit(limit)
            .toArray()
        : initialUniqueUsers

    // Fetch cluster members only on Page 1 so subsequent pages fetch purely the 20 unique accounts.
    const sharedMatchingDocs =
      effectivePage === 1 && allSharedIds.length > 0
        ? await usersCol
            .find({ ...baseQuery, _id: { $in: allSharedIds } })
            .sort({ createdAt: -1, _id: -1 })
            .toArray()
        : []

    const idsForSecurity = [
      ...uniquePageUsers.map((u) => u._id),
      ...sharedMatchingDocs.map((u) => u._id),
    ]
    const secRows =
      idsForSecurity.length > 0
        ? await securityCol
            .find(
              { _id: { $in: idsForSecurity } },
              { projection: { _id: 1, lastRiskReason: 1 } }
            )
            .toArray()
        : []
    const reasonByUserId = new Map(
      secRows.map((s) => [s._id, s.lastRiskReason || null])
    )

    const sharedDocMap = new Map(sharedMatchingDocs.map((u) => [u._id, u]))
    const formattedClusters: {
      clusterId: string
      clusterFp: string
      combinedBalance: number
      members: ReturnType<typeof serializeAdminUser>[]
    }[] = []
    const leftoverClusterUsers: ReturnType<typeof serializeAdminUser>[] = []

    if (effectivePage === 1) {
      for (const comp of clusterComponents) {
        const matchingDocs = comp.userIds
          .map((id) => sharedDocMap.get(id))
          .filter((d): d is UserDoc => Boolean(d))
        if (matchingDocs.length === 0) continue

        const allNamesInCluster = matchingDocs.map((d) => d.username)
        const serialized = matchingDocs.map((d) =>
          serializeAdminUser(
            d,
            reasonByUserId,
            clusterMetaByUserId.get(d._id),
            allNamesInCluster.filter((n) => n !== d.username)
          )
        )

        if (serialized.length >= 2) {
          formattedClusters.push({
            clusterId: comp.clusterId,
            clusterFp: comp.clusterFp,
            combinedBalance: serialized.reduce((s, m) => s + m.balance, 0),
            members: serialized,
          })
        } else {
          leftoverClusterUsers.push(...serialized)
        }
      }
    }

    const formattedUniqueUsers = [
      ...leftoverClusterUsers,
      ...uniquePageUsers.map((u) =>
        serializeAdminUser(u, reasonByUserId, undefined, [])
      ),
    ]

    return NextResponse.json({
      clubDevices: true,
      totalUsers,
      totalMatching,
      deviceClusterCount: formattedClusters.length,
      clusters: formattedClusters,
      pagination: {
        page: effectivePage,
        limit,
        totalItems: totalUniqueMatching,
        totalPages,
        hasPrev: effectivePage > 1,
        hasNext: effectivePage < totalPages,
      },
      users: formattedUniqueUsers,
    })
  } catch (err) {
    console.error("Admin users list error:", err)
    return NextResponse.json(
      { error: "Failed to load users list." },
      { status: 500 }
    )
  }
}
