import crypto from "crypto"
import { NextResponse } from "next/server"
import { getSession, isSameOriginRequest } from "@/lib/auth"
import { getClientIp, hashIdentifier } from "@/lib/crypto-vault"
import type { DeviceFingerprintInput } from "@/lib/fingerprint"
import {
  type AffiliateOfferDoc,
  getDb,
  type OfferClickDoc,
  type UserDoc,
} from "@/lib/mongodb"

function buildTrackedUrl(template: string, clickId: string): string | null {
  try {
    let raw = template.trim()
    const encoded = encodeURIComponent(clickId)
    if (raw.includes("{click_id}") || raw.includes("{subid}")) {
      raw = raw
        .replace(/\{click_id\}/gi, encoded)
        .replace(/\{subid\}/gi, encoded)
      const parsed = new URL(raw)
      if (parsed.protocol !== "https:") return null
      return parsed.toString()
    }

    const parsed = new URL(raw)
    if (parsed.protocol !== "https:") return null
    if (!parsed.searchParams.has("subid")) {
      parsed.searchParams.set("subid", clickId)
    }
    return parsed.toString()
  } catch {
    return null
  }
}

function parseFpHash(raw: unknown): DeviceFingerprintInput["fpHash"] | null {
  if (!raw || typeof raw !== "object") return null
  const obj = raw as Record<string, unknown>
  if (typeof obj.fpHash === "string" && /^[a-f0-9]{64}$/i.test(obj.fpHash)) {
    return obj.fpHash.toLowerCase()
  }
  return null
}

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
  }

  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const body = await req.json()
    const offerId = String(body.offerId || "").trim()
    const fpHash = parseFpHash(body.fp)

    if (!offerId) {
      return NextResponse.json({ error: "Missing offerId." }, { status: 400 })
    }

    const db = await getDb()
    const [user, offer] = await Promise.all([
      db
        .collection<UserDoc>("users")
        .findOne(
          { _id: session.userId },
          { projection: { status: 1 } }
        ),
      db
        .collection<AffiliateOfferDoc>("affiliate_offers")
        .findOne({ _id: offerId, isActive: true }),
    ])

    if (!user || user.status === "suspended") {
      return NextResponse.json(
        { error: "Account unavailable." },
        { status: 403 }
      )
    }

    if (!offer) {
      return NextResponse.json(
        { error: "This offer is no longer active." },
        { status: 404 }
      )
    }

    const clicksCol = db.collection<OfferClickDoc>("offer_clicks")
    const tenMinutesAgo = new Date(Date.now() - 10 * 60_000)
    const recentClickCount = await clicksCol.countDocuments({
      userId: session.userId,
      createdAt: { $gte: tenMinutesAgo },
    })

    if (recentClickCount >= 20) {
      return NextResponse.json(
        { error: "Too many task clicks recently. Please wait a few minutes." },
        { status: 429 }
      )
    }

    const clickId = `clk_${crypto.randomBytes(12).toString("hex")}`
    const redirectUrl = buildTrackedUrl(offer.trackingUrlTemplate, clickId)
    if (!redirectUrl) {
      return NextResponse.json(
        { error: "Offer URL misconfigured (HTTPS required)." },
        { status: 500 }
      )
    }

    const ipHash = hashIdentifier(`ip:${getClientIp(req)}`)
    const now = new Date()

    await clicksCol.insertOne({
      _id: crypto.randomUUID(),
      clickId,
      userId: session.userId,
      offerId: offer._id,
      offerTitle: offer.title,
      network: offer.network,
      expectedRewardInr: Number(offer.userRewardInr),
      grossPayoutInr: Number(offer.grossPayoutInr),
      ipHash,
      fpHash,
      status: "clicked",
      userProofRef: null,
      externalTxId: null,
      creditedAmountInr: 0,
      rejectionReason: null,
      createdAt: now,
      updatedAt: now,
    })

    return NextResponse.json({
      ok: true,
      clickId,
      redirectUrl,
    })
  } catch (err) {
    console.error("Offer click tracking error:", err)
    return NextResponse.json(
      { error: "Could not start task tracking." },
      { status: 500 }
    )
  }
}
