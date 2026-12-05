import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import {
  BETTING_LEDGER_SOURCES,
  GAME_LEDGER_SOURCE_MAP,
  WALLET_LEDGER_SOURCES,
  getDb,
  type CasinoGameType,
  type LedgerEntryDoc,
  type LedgerSource,
  type UserDoc,
} from "@/lib/mongodb"

type HistoryTab = "wallet" | "betting"

const DEFAULT_PAGE_LIMIT = 12
const MAX_PAGE_LIMIT = 50
const BETTING_SOURCE_LIST: LedgerSource[] = [...BETTING_LEDGER_SOURCES]
const WALLET_SOURCE_SET = new Set<string>(WALLET_LEDGER_SOURCES)

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100
}

function isCasinoGameKey(val: string | null): val is CasinoGameType {
  return Boolean(val && Object.hasOwn(GAME_LEDGER_SOURCE_MAP, val))
}

export async function GET(req: Request) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const url = new URL(req.url)
  const rawTab = url.searchParams.get("tab")
  const tab: HistoryTab = rawTab === "betting" ? "betting" : "wallet"

  const rawPage = Number.parseInt(url.searchParams.get("page") || "1", 10)
  const requestedPage = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1

  const rawLimit = Number.parseInt(
    url.searchParams.get("limit") || String(DEFAULT_PAGE_LIMIT),
    10
  )
  const limit = Number.isFinite(rawLimit)
    ? Math.min(MAX_PAGE_LIMIT, Math.max(1, rawLimit))
    : DEFAULT_PAGE_LIMIT

  const directionFilter = url.searchParams.get("direction")
  const sourceFilter = url.searchParams.get("source")
  const gameFilter = url.searchParams.get("game")
  const includeSummary = url.searchParams.get("includeSummary") !== "0"

  const bettingScopeSources: LedgerSource[] = isCasinoGameKey(gameFilter)
    ? [...GAME_LEDGER_SOURCE_MAP[gameFilter]]
    : BETTING_SOURCE_LIST

  const query: Record<string, unknown> = { userId: session.userId }
  if (tab === "betting") {
    query.source = { $in: bettingScopeSources }
  } else if (sourceFilter && WALLET_SOURCE_SET.has(sourceFilter)) {
    query.source = sourceFilter
  } else {
    query.source = { $nin: BETTING_SOURCE_LIST }
  }

  if (directionFilter === "CREDIT" || directionFilter === "DEBIT") {
    query.direction = directionFilter
  }

  const db = await getDb()
  const usersCol = db.collection<UserDoc>("users")
  const ledgerCol = db.collection<LedgerEntryDoc>("ledger_entries")

  const userPromise = usersCol.findOne(
    { _id: session.userId },
    { projection: { username: 1, balance: 1, status: 1 } }
  )

  const countPromise = ledgerCol.countDocuments(query)
  const skip = (requestedPage - 1) * limit
  const entriesPromise = ledgerCol
    .find(query)
    .sort({ createdAt: -1, _id: -1 })
    .skip(skip)
    .limit(limit)
    .toArray()

  const summaryPromise = !includeSummary
    ? Promise.resolve(null)
    : tab === "betting"
      ? ledgerCol
          .aggregate<{ _id: string; total: number; count: number }>([
            {
              $match: {
                userId: session.userId,
                source: { $in: bettingScopeSources },
                status: { $ne: "reversed" },
              },
            },
            {
              $group: {
                _id: "$direction",
                total: { $sum: "$amountInr" },
                count: { $sum: 1 },
              },
            },
          ])
          .toArray()
      : ledgerCol
          .aggregate<{
            _id: { direction: string; source: string }
            total: number
            count: number
          }>([
            {
              $match: {
                userId: session.userId,
                source: { $nin: BETTING_SOURCE_LIST },
                status: { $ne: "reversed" },
              },
            },
            {
              $group: {
                _id: { direction: "$direction", source: "$source" },
                total: { $sum: "$amountInr" },
                count: { $sum: 1 },
              },
            },
          ])
          .toArray()

  const [user, totalItems, initialEntries, aggRows] = await Promise.all([
    userPromise,
    countPromise,
    entriesPromise,
    summaryPromise,
  ])

  const totalPages = Math.max(1, Math.ceil(totalItems / limit))
  const effectivePage = Math.min(requestedPage, totalPages)

  // If caller requested a page beyond current filtered total, fetch the valid last page once.
  const entries =
    initialEntries.length === 0 &&
    totalItems > 0 &&
    requestedPage > effectivePage
      ? await ledgerCol
          .find(query)
          .sort({ createdAt: -1, _id: -1 })
          .skip((effectivePage - 1) * limit)
          .limit(limit)
          .toArray()
      : initialEntries

  let walletSummary: {
    bonusesTotal: number
    refundsTotal: number
    totalCredited: number
    withdrawnTotal: number
    totalDebited: number
    transactionCount: number
  } | null = null

  let bettingSummary: {
    totalWagered: number
    totalWon: number
    betsCount: number
    winsCount: number
  } | null = null

  if (aggRows && tab === "betting") {
    const betRows = aggRows as { _id: string; total: number; count: number }[]
    const debitRow = betRows.find((r) => r._id === "DEBIT")
    const creditRow = betRows.find((r) => r._id === "CREDIT")
    const totalWagered = round2(debitRow?.total || 0)
    const totalWon = round2(creditRow?.total || 0)
    bettingSummary = {
      totalWagered,
      totalWon,
      betsCount: Number(debitRow?.count || 0),
      winsCount: Number(creditRow?.count || 0),
    }
  } else if (aggRows && tab === "wallet") {
    const walletRows = aggRows as {
      _id: { direction: string; source: string }
      total: number
      count: number
    }[]
    let bonusesTotal = 0
    let refundsTotal = 0
    let totalCredited = 0
    let withdrawnTotal = 0
    let totalDebited = 0
    let transactionCount = 0

    for (const row of walletRows) {
      const amt = Number(row.total || 0)
      transactionCount += Number(row.count || 0)
      if (row._id.direction === "CREDIT") {
        totalCredited += amt
        if (row._id.source === "beta_bonus" || row._id.source === "daily_streak") {
          bonusesTotal += amt
        } else if (row._id.source === "withdrawal_refund") {
          refundsTotal += amt
        }
      } else if (row._id.direction === "DEBIT") {
        totalDebited += amt
        if (row._id.source === "withdrawal") {
          withdrawnTotal += amt
        }
      }
    }

    walletSummary = {
      bonusesTotal: round2(bonusesTotal),
      refundsTotal: round2(refundsTotal),
      totalCredited: round2(totalCredited),
      withdrawnTotal: round2(withdrawnTotal),
      totalDebited: round2(totalDebited),
      transactionCount,
    }
  }

  return NextResponse.json({
    tab,
    account: {
      username: user?.username || null,
      currentBalance: round2(user?.balance || 0),
      accountStatus: user?.status || "active",
    },
    ...(walletSummary ? { walletSummary } : {}),
    ...(bettingSummary ? { bettingSummary } : {}),
    pagination: {
      page: effectivePage,
      limit,
      totalItems,
      totalPages,
      hasPrev: effectivePage > 1,
      hasNext: effectivePage < totalPages,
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
