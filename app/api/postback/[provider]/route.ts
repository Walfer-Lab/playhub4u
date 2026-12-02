import { NextResponse } from "next/server"
import { creditOfferPostback } from "@/lib/db-ops"
import {
  calculateInrRevenueSplit,
  calculateRevenueSplit,
  MAX_SINGLE_OFFER_INR,
  MAX_SINGLE_POSTBACK_USD,
} from "@/lib/earn"
import { getDb, type OfferClickDoc } from "@/lib/mongodb"
import { verifyAndParsePostback } from "@/lib/providers"

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function handlePostback(
  req: Request,
  context: { params: Promise<{ provider: string }> }
) {
  const { provider: rawProvider } = await context.params
  const provider = rawProvider.trim().toLowerCase()
  const url = new URL(req.url)

  const params: Record<string, string> = {}
  url.searchParams.forEach((value, key) => {
    params[key] = value
  })

  if (req.method === "POST") {
    const contentType = req.headers.get("content-type") || ""
    try {
      if (contentType.includes("application/json")) {
        const body = await req.json()
        for (const [k, v] of Object.entries(body || {})) {
          if (v !== undefined && v !== null) params[k] = String(v)
        }
      } else if (contentType.includes("application/x-www-form-urlencoded")) {
        const form = await req.formData()
        form.forEach((value, key) => {
          params[key] = String(value)
        })
      }
    } catch {
      // Ignore malformed body; query params still inspected
    }
  }

  const parsed = verifyAndParsePostback(provider, url, params, req.headers)
  if (!parsed.ok) {
    return new NextResponse(parsed.error, { status: parsed.status })
  }

  const {
    externalTxId,
    userId: rawUserId,
    clickId,
    grossUsd,
    grossInrOverride,
    offerName,
    taskType,
    isReversal,
    isPending,
  } = parsed.data

  let resolvedUserId = rawUserId
  let matchedClick: OfferClickDoc | null = null

  if (clickId) {
    const db = await getDb()
    matchedClick = await db
      .collection<OfferClickDoc>("offer_clicks")
      .findOne({ clickId })
    if (matchedClick) {
      resolvedUserId = matchedClick.userId
    } else if (!UUID_REGEX.test(resolvedUserId)) {
      return new NextResponse("Unknown click_id", { status: 404 })
    }
  }

  if (!UUID_REGEX.test(resolvedUserId)) {
    return new NextResponse("Invalid user_id", { status: 400 })
  }

  if (!isReversal && !isPending) {
    const hasInr =
      typeof grossInrOverride === "number" &&
      Number.isFinite(grossInrOverride) &&
      grossInrOverride > 0
    const hasUsd = Number.isFinite(grossUsd) && grossUsd > 0

    if (!hasInr && !hasUsd) {
      return new NextResponse("Ignored zero payout", { status: 200 })
    }

    if (
      (hasUsd && grossUsd > MAX_SINGLE_POSTBACK_USD) ||
      (hasInr && (grossInrOverride as number) > MAX_SINGLE_OFFER_INR)
    ) {
      return new NextResponse("Payout exceeds automatic ceiling", {
        status: 400,
      })
    }
  }

  const split =
    typeof grossInrOverride === "number" && grossInrOverride > 0
      ? calculateInrRevenueSplit(grossInrOverride)
      : calculateRevenueSplit(grossUsd)

  const cappedUserRewardInr = matchedClick
    ? Math.min(split.userRewardInr, matchedClick.expectedRewardInr)
    : split.userRewardInr
  const adjustedProfitInr = Math.max(
    0,
    Math.round((split.grossInr - cappedUserRewardInr) * 100) / 100
  )

  try {
    const result = await creditOfferPostback({
      provider,
      externalTxId,
      userId: resolvedUserId,
      clickId: matchedClick?.clickId,
      offerName: matchedClick?.offerTitle || offerName,
      taskType,
      grossUsd: split.grossUsd,
      grossInr: split.grossInr,
      userRewardInr: cappedUserRewardInr,
      platformProfitInr: adjustedProfitInr,
      isReversal,
      isPending,
      rawPayload: params,
    })

    if (!result.ok) {
      if (result.error === "user_suspended") {
        return new NextResponse("User suspended", { status: 403 })
      }
      if (result.error === "user_not_found") {
        return new NextResponse("User not found", { status: 404 })
      }
    }

    return new NextResponse("1", {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    })
  } catch (err) {
    console.error("Postback Mongo error:", err)
    return new NextResponse("Database error", { status: 500 })
  }
}

export async function GET(
  req: Request,
  context: { params: Promise<{ provider: string }> }
) {
  return handlePostback(req, context)
}

export async function POST(
  req: Request,
  context: { params: Promise<{ provider: string }> }
) {
  return handlePostback(req, context)
}
