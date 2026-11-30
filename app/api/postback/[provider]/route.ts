import { NextResponse } from "next/server"
import { calculateRevenueSplit } from "@/lib/earn"
import { verifyAndParsePostback } from "@/lib/providers"
import { supabase } from "@/lib/supabase"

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

  const { externalTxId, userId, grossUsd, offerName, taskType, isReversal } =
    parsed.data

  if (!UUID_REGEX.test(userId)) {
    return new NextResponse("Invalid user_id", { status: 400 })
  }

  const split = calculateRevenueSplit(grossUsd)

  const { data, error } = await supabase.rpc("credit_offer_postback", {
    p_provider: provider,
    p_external_tx_id: externalTxId,
    p_user_id: userId,
    p_offer_name: offerName,
    p_task_type: taskType,
    p_gross_usd: split.grossUsd,
    p_gross_inr: split.grossInr,
    p_user_reward_inr: split.userRewardInr,
    p_platform_profit_inr: split.platformProfitInr,
    p_is_reversal: isReversal,
    p_raw_payload: params,
  })

  if (error) {
    console.error("Postback RPC error:", error)
    return new NextResponse("Database error", { status: 500 })
  }

  if (data && data.ok === false && data.error === "user_not_found") {
    return new NextResponse("User not found", { status: 404 })
  }

  // Standard "1" response expected by CPX / BitLabs / Offerwalls to stop retries
  return new NextResponse("1", {
    status: 200,
    headers: { "Content-Type": "text/plain" },
  })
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
