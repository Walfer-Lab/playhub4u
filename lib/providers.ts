import crypto from "crypto"
import { usdToUserInr } from "@/lib/earn"

//hello ji

export type ProviderId =
  | "cpx"
  | "bitlabs"
  | "torox"
  | "ayet"
  | "cuelinks"
  | "vcommission"
  | "admitad"
  | "mylead"
  | "affiliate"

export interface NativeSurvey {
  id: string
  provider: "cpx" | "bitlabs"
  title: string
  category: string
  minutes: number
  rating: number
  rewardInr: number
  grossUsd: number
  clickUrl: string
  isHot?: boolean
}

export interface ProviderWall {
  id: ProviderId
  name: string
  kind: "survey" | "offerwall"
  badge: string
  description: string
  configured: boolean
  iframeUrl: string | null
  envHint: string
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a.trim().toLowerCase(), "utf8")
  const bufB = Buffer.from(b.trim().toLowerCase(), "utf8")
  if (bufA.length === 0 || bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

function isSafeHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== "string") return false
  try {
    return new URL(raw).protocol === "https:"
  } catch {
    return false
  }
}

export function buildProviderWalls(
  userId: string,
  username: string
): ProviderWall[] {
  const cpxAppId = process.env.CPX_APP_ID?.trim()
  const cpxSecret = process.env.CPX_SECRET?.trim()
  let cpxUrl: string | null = null
  if (cpxAppId && cpxSecret) {
    const hash = crypto
      .createHash("md5")
      .update(`${userId}-${cpxSecret}`)
      .digest("hex")
    const params = new URLSearchParams({
      app_id: cpxAppId,
      ext_user_id: userId,
      secure_hash: hash,
      username,
      subid_1: "web",
    })
    cpxUrl = `https://offers.cpx-research.com/index.php?${params.toString()}`
  }

  const bitlabsToken = process.env.BITLABS_TOKEN?.trim()
  let bitlabsUrl: string | null = null
  if (bitlabsToken) {
    const params = new URLSearchParams({
      uid: userId,
      token: bitlabsToken,
    })
    bitlabsUrl = `https://web.bitlabs.ai/?${params.toString()}`
  }

  const toroxPubId = process.env.TOROX_PUB_ID?.trim()
  const toroxAppId = process.env.TOROX_APP_ID?.trim()
  let toroxUrl: string | null = null
  if (toroxPubId && toroxAppId) {
    toroxUrl = `https://torox.io/ifr/show/${encodeURIComponent(toroxPubId)}/${encodeURIComponent(userId)}/${encodeURIComponent(toroxAppId)}`
  }

  const ayetAdslot = process.env.AYET_ADSLOT_ID?.trim()
  let ayetUrl: string | null = null
  if (ayetAdslot) {
    const params = new URLSearchParams({
      externalIdentifier: userId,
    })
    ayetUrl = `https://www.ayetstudios.com/offers/web_offerwall/${encodeURIComponent(ayetAdslot)}?${params.toString()}`
  }

  return [
    {
      id: "cpx",
      name: "CPX Research",
      kind: "survey",
      badge: "High Fill • Screen-Out Bonus",
      description:
        "Top market-research surveys with partial rewards even when disqualified.",
      configured: Boolean(cpxUrl),
      iframeUrl: cpxUrl,
      envHint: "CPX_APP_ID & CPX_SECRET",
    },
    {
      id: "bitlabs",
      name: "BitLabs Surveys",
      kind: "survey",
      badge: "Fast Payouts",
      description:
        "Curated short surveys & product feedback questionnaires.",
      configured: Boolean(bitlabsUrl),
      iframeUrl: bitlabsUrl,
      envHint: "BITLABS_TOKEN & BITLABS_SECRET",
    },
    {
      id: "torox",
      name: "ToroX Offerwall",
      kind: "offerwall",
      badge: "₹15 – ₹250+ Tasks",
      description:
        "Install partner apps, try games, and complete sign-up milestones.",
      configured: Boolean(toroxUrl),
      iframeUrl: toroxUrl,
      envHint: "TOROX_PUB_ID, TOROX_APP_ID & TOROX_SECRET",
    },
    {
      id: "ayet",
      name: "AyeT-Studios",
      kind: "offerwall",
      badge: "App & Game Quests",
      description:
        "High-converting mobile & web tasks verified via instant S2S postbacks.",
      configured: Boolean(ayetUrl),
      iframeUrl: ayetUrl,
      envHint: "AYET_ADSLOT_ID & AYET_SECRET",
    },
  ]
}

export async function fetchNativeSurveys(
  userId: string,
  ip: string,
  userAgent: string
): Promise<{ surveys: NativeSurvey[]; liveProviders: string[] }> {
  const surveys: NativeSurvey[] = []
  const liveProviders: string[] = []

  const tasks: Promise<void>[] = []

  const cpxAppId = process.env.CPX_APP_ID?.trim()
  const cpxSecret = process.env.CPX_SECRET?.trim()
  if (cpxAppId && cpxSecret) {
    liveProviders.push("cpx")
    tasks.push(
      (async () => {
        try {
          const hash = crypto
            .createHash("md5")
            .update(`${userId}-${cpxSecret}`)
            .digest("hex")
          const params = new URLSearchParams({
            app_id: cpxAppId,
            ext_user_id: userId,
            output_method: "api",
            ip_user: ip,
            user_agent: userAgent,
            limit: "12",
            secure_hash: hash,
          })
          const res = await fetch(
            `https://live-api.cpx-research.com/api/get-surveys.php?${params.toString()}`,
            { signal: AbortSignal.timeout(4000), cache: "no-store" }
          )
          if (!res.ok) return
          const data = await res.json()
          const list = Array.isArray(data?.surveys) ? data.surveys : []
          for (const item of list) {
            const grossUsd = Number(item.payout_publisher_usd || item.payout || 0)
            const rewardInr = usdToUserInr(grossUsd)
            if (rewardInr <= 0 || !isSafeHttpsUrl(item.href)) continue
            surveys.push({
              id: `cpx-${item.id}`,
              provider: "cpx",
              title: String(item.type || "Consumer Feedback Survey"),
              category: "Market Research",
              minutes: Math.max(1, Number(item.loi || 5)),
              rating: Math.min(5, Math.max(3, Number(item.statistics_rating_avg || 4.4))),
              rewardInr,
              grossUsd,
              clickUrl: item.href,
              isHot: rewardInr >= 20,
            })
          }
        } catch {
          // Non-fatal: external survey network timeout should not break dashboard
        }
      })()
    )
  }

  const bitlabsToken = process.env.BITLABS_TOKEN?.trim()
  if (bitlabsToken) {
    liveProviders.push("bitlabs")
    tasks.push(
      (async () => {
        try {
          const res = await fetch(
            "https://api.bitlabs.ai/v2/client/surveys?platform=WEB",
            {
              headers: {
                "X-Api-Token": bitlabsToken,
                "X-User-Id": userId,
                Accept: "application/json",
              },
              signal: AbortSignal.timeout(4000),
              cache: "no-store",
            }
          )
          if (!res.ok) return
          const data = await res.json()
          const list = Array.isArray(data?.data?.surveys)
            ? data.data.surveys
            : []
          for (const item of list) {
            // BitLabs v2 value is typically in USD cents or points depending on app config;
            // treat numeric `cpi` (USD) when present, fallback to `value` / 100
            const grossUsd = Number(
              item.cpi ?? (typeof item.value === "number" ? item.value / 100 : 0)
            )
            const rewardInr = usdToUserInr(grossUsd)
            if (rewardInr <= 0 || !isSafeHttpsUrl(item.click_url)) continue
            surveys.push({
              id: `bitlabs-${item.id}`,
              provider: "bitlabs",
              title: String(item.category?.name || "Quick Opinion Survey"),
              category: String(item.category?.name || "Survey"),
              minutes: Math.max(1, Number(item.loi || 5)),
              rating: Math.min(5, Math.max(3, Number(item.rating || 4.5))),
              rewardInr,
              grossUsd,
              clickUrl: item.click_url,
              isHot: rewardInr >= 20,
            })
          }
        } catch {
          // Non-fatal
        }
      })()
    )
  }

  await Promise.all(tasks)
  surveys.sort((a, b) => b.rewardInr - a.rewardInr)
  return { surveys, liveProviders }
}

export interface ParsedPostback {
  provider: ProviderId
  externalTxId: string
  userId: string
  clickId?: string
  grossUsd: number
  grossInrOverride?: number
  offerName: string
  taskType: "survey" | "offer" | "screenout"
  isReversal: boolean
  isPending?: boolean
}

export function verifyAndParsePostback(
  provider: string,
  url: URL,
  params: Record<string, string>,
  headers: Headers
): { ok: true; data: ParsedPostback } | { ok: false; status: number; error: string } {
  if (provider === "cpx") {
    const secret = process.env.CPX_SECRET?.trim()
    if (!secret) {
      return { ok: false, status: 503, error: "CPX_SECRET not configured" }
    }
    const transId = params.trans_id || ""
    const userId = params.user_id || params.ext_user_id || ""
    const providedHash = params.hash || ""
    const expectedHash = crypto
      .createHash("md5")
      .update(`${transId}-${secret}`)
      .digest("hex")

    if (!transId || !userId || !timingSafeHexEqual(providedHash, expectedHash)) {
      return { ok: false, status: 403, error: "Invalid CPX signature" }
    }

    const statusCode = params.status || "1"
    const grossUsd = Number(params.amount_usd || 0)
    const isScreenout =
      params.type === "out" || (grossUsd > 0 && grossUsd <= 0.03)

    return {
      ok: true,
      data: {
        provider: "cpx",
        externalTxId: transId,
        userId,
        grossUsd,
        offerName:
          params.offer_name ||
          (isScreenout ? "CPX Screen-Out Bonus" : "CPX Research Survey"),
        taskType: isScreenout ? "screenout" : "survey",
        isReversal: statusCode === "2",
      },
    }
  }

  if (provider === "bitlabs") {
    const secret = process.env.BITLABS_SECRET?.trim()
    if (!secret) {
      return { ok: false, status: 503, error: "BITLABS_SECRET not configured" }
    }
    const providedHash = params.hash || ""
    // BitLabs signs the public callback URL excluding the `hash` query parameter using HMAC-SHA1
    const cleanUrl = new URL(url.toString())
    const forwardedHost = headers.get("x-forwarded-host")
    const forwardedProto = headers.get("x-forwarded-proto")
    if (forwardedHost) cleanUrl.host = forwardedHost
    if (forwardedProto) cleanUrl.protocol = `${forwardedProto}:`
    cleanUrl.searchParams.delete("hash")

    const expectedHash = crypto
      .createHmac("sha1", secret)
      .update(cleanUrl.toString())
      .digest("hex")

    const transId = params.tx || params.trans_id || ""
    const userId = params.uid || params.user_id || ""
    if (!transId || !userId || !timingSafeHexEqual(providedHash, expectedHash)) {
      return { ok: false, status: 403, error: "Invalid BitLabs signature" }
    }

    const rawUsd = Number(params.val || params.amount_usd || 0)
    const type = (params.type || "").toUpperCase()
    const isReversal = type === "RECONCILIATION" || rawUsd < 0

    return {
      ok: true,
      data: {
        provider: "bitlabs",
        externalTxId: transId,
        userId,
        grossUsd: Math.abs(rawUsd),
        offerName:
          params.offer_name ||
          (type === "SCREENOUT" ? "BitLabs Screen-Out Bonus" : "BitLabs Survey"),
        taskType: type === "SCREENOUT" ? "screenout" : "survey",
        isReversal,
      },
    }
  }

  if (provider === "torox") {
    const secret = process.env.TOROX_SECRET?.trim()
    if (!secret) {
      return { ok: false, status: 503, error: "TOROX_SECRET not configured" }
    }
    const transId = params.id || params.trans_id || ""
    const oid = params.oid || ""
    const userId = params.user_id || ""
    const providedSig = params.sig || ""
    const expectedSig = crypto
      .createHash("md5")
      .update(`${oid}-${userId}-${secret}`)
      .digest("hex")

    if (!transId || !userId || !timingSafeHexEqual(providedSig, expectedSig)) {
      return { ok: false, status: 403, error: "Invalid ToroX signature" }
    }

    const grossUsd = Number(params.payout || params.amount_usd || 0)
    const isReversal = params.status === "2" || grossUsd < 0

    return {
      ok: true,
      data: {
        provider: "torox",
        externalTxId: transId,
        userId,
        grossUsd: Math.abs(grossUsd),
        offerName: params.o_name || "ToroX App Offer",
        taskType: "offer",
        isReversal,
      },
    }
  }

  if (provider === "ayet") {
    const secret = process.env.AYET_SECRET?.trim()
    if (!secret) {
      return { ok: false, status: 503, error: "AYET_SECRET not configured" }
    }
    const providedSig =
      headers.get("x-ayetstudios-security-hash") || params.security_hash || ""
    const sortedKeys = Object.keys(params)
      .filter((k) => k !== "security_hash")
      .sort()
    const queryStr = sortedKeys
      .map((k) => `${k}=${params[k]}`)
      .join("&")
    const expectedSig = crypto
      .createHmac("sha256", secret)
      .update(queryStr)
      .digest("hex")

    const transId = params.transaction_id || ""
    const userId = params.external_identifier || ""
    if (!transId || !userId || !timingSafeHexEqual(providedSig, expectedSig)) {
      return { ok: false, status: 403, error: "Invalid AyeT signature" }
    }

    const grossUsd = Number(params.payout_usd || 0)
    const isReversal = params.is_chargeback === "1" || grossUsd < 0

    return {
      ok: true,
      data: {
        provider: "ayet",
        externalTxId: transId,
        userId,
        grossUsd: Math.abs(grossUsd),
        offerName: params.offer_name || "AyeT Offer Task",
        taskType: "offer",
        isReversal,
      },
    }
  }

  if (
    provider === "cuelinks" ||
    provider === "vcommission" ||
    provider === "admitad" ||
    provider === "mylead" ||
    provider === "affiliate"
  ) {
    const providerEnvKey = `${provider.toUpperCase()}_SECRET`
    const secret =
      process.env[providerEnvKey]?.trim() ||
      process.env.AFFILIATE_POSTBACK_SECRET?.trim()
    if (!secret) {
      return {
        ok: false,
        status: 503,
        error: `${providerEnvKey} or AFFILIATE_POSTBACK_SECRET not configured`,
      }
    }

    const providedToken =
      headers.get("x-postback-secret") ||
      params.token ||
      params.secret ||
      params.sig ||
      ""

    if (!timingSafeHexEqual(providedToken, secret)) {
      return { ok: false, status: 403, error: "Invalid affiliate signature" }
    }

    const clickId =
      params.click_id ||
      params.subid ||
      params.subid1 ||
      params.ml_sub1 ||
      params.aff_sub ||
      params.sub_id ||
      ""
    const userId = params.user_id || params.uid || ""
    const transId =
      params.tx_id ||
      params.transaction_id ||
      params.conversion_id ||
      params.order_id ||
      clickId ||
      ""

    if (!transId || (!clickId && !userId)) {
      return {
        ok: false,
        status: 400,
        error: "Missing transaction_id or click_id/user_id",
      }
    }

    const rawStatus = (params.status || "approved").trim().toLowerCase()
    const isPending =
      rawStatus === "pending" ||
      rawStatus === "unconfirmed" ||
      rawStatus === "hold" ||
      rawStatus === "0"

    const rawInr = Number(
      params.payout_inr || params.commission_inr || params.inr || 0
    )
    const rawUsd = Number(
      params.payout_usd || params.amount_usd || params.payout || 0
    )

    const isReversal =
      rawStatus === "rejected" ||
      rawStatus === "cancelled" ||
      rawStatus === "canceled" ||
      rawStatus === "declined" ||
      rawStatus === "reversed" ||
      rawStatus === "2" ||
      rawInr < 0 ||
      rawUsd < 0

    return {
      ok: true,
      data: {
        provider,
        externalTxId: transId,
        userId,
        clickId: clickId || undefined,
        grossUsd: rawInr > 0 ? 0 : Math.abs(rawUsd),
        grossInrOverride: rawInr !== 0 ? Math.abs(rawInr) : undefined,
        offerName:
          params.offer_name ||
          params.campaign_name ||
          `${provider.toUpperCase()} Partner Task`,
        taskType: "offer",
        isReversal,
        isPending,
      },
    }
  }

  return { ok: false, status: 404, error: "Unknown provider" }
}
