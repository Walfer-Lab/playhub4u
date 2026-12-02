import crypto from "crypto"
import { NextResponse } from "next/server"
import { getAdminSession, isSameOriginRequest } from "@/lib/auth"
import { calculateInrRevenueSplit, MAX_SINGLE_OFFER_INR } from "@/lib/earn"
import {
  type AffiliateNetwork,
  type AffiliateOfferDoc,
  getDb,
} from "@/lib/mongodb"

const ALLOWED_NETWORKS: AffiliateNetwork[] = [
  "cuelinks",
  "vcommission",
  "admitad",
  "mylead",
  "earnkaro",
  "custom",
]

function isValidHttpsUrl(raw: string): boolean {
  try {
    const clean = raw
      .replace(/\{click_id\}/gi, "clk_test")
      .replace(/\{subid\}/gi, "clk_test")
    return new URL(clean).protocol === "https:"
  } catch {
    return false
  }
}

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
  }
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const body = await req.json()
    const title = String(body.title || "").trim().slice(0, 100)
    const networkRaw = String(body.network || "cuelinks")
      .trim()
      .toLowerCase() as AffiliateNetwork
    const network: AffiliateNetwork = ALLOWED_NETWORKS.includes(networkRaw)
      ? networkRaw
      : "custom"
    const category = String(body.category || "App & Sign-up")
      .trim()
      .slice(0, 48)
    const description = String(body.description || "").trim().slice(0, 300)
    const trackingUrlTemplate = String(body.trackingUrlTemplate || "").trim()
    const verificationTime = String(body.verificationTime || "15 mins – 24 hrs")
      .trim()
      .slice(0, 40)

    const grossPayoutInr = Math.round(Number(body.grossPayoutInr || 0) * 100) / 100
    const split = calculateInrRevenueSplit(grossPayoutInr)
    const requestedReward = Number(body.userRewardInr || split.userRewardInr)
    const userRewardInr = Math.min(
      split.userRewardInr,
      Math.max(1, Math.round(requestedReward * 100) / 100)
    )

    const rawSteps = Array.isArray(body.steps)
      ? body.steps
      : String(body.stepsText || "")
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean)
    const steps =
      rawSteps.length > 0
        ? rawSteps.slice(0, 5).map((s: unknown) => String(s).slice(0, 140))
        : [
            "Tap Start Task and open the official partner page.",
            "Install or complete sign-up using this same browser & device.",
            "Return here and track verification status automatically.",
          ]

    if (!title || title.length < 3) {
      return NextResponse.json(
        { error: "Offer title must be at least 3 characters." },
        { status: 400 }
      )
    }

    if (!isValidHttpsUrl(trackingUrlTemplate)) {
      return NextResponse.json(
        { error: "Tracking URL must be a valid HTTPS link." },
        { status: 400 }
      )
    }

    if (
      !Number.isFinite(grossPayoutInr) ||
      grossPayoutInr < 2 ||
      grossPayoutInr > MAX_SINGLE_OFFER_INR
    ) {
      return NextResponse.json(
        {
          error: `Gross payout must be between ₹2 and ₹${MAX_SINGLE_OFFER_INR}.`,
        },
        { status: 400 }
      )
    }

    const db = await getDb()
    const now = new Date()
    const doc: AffiliateOfferDoc = {
      _id: crypto.randomUUID(),
      title,
      network,
      category,
      description:
        description ||
        "Complete the partner steps carefully using a fresh signup on this device.",
      steps,
      trackingUrlTemplate,
      grossPayoutInr,
      userRewardInr,
      verificationTime,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    }

    await db.collection<AffiliateOfferDoc>("affiliate_offers").insertOne(doc)

    return NextResponse.json({
      ok: true,
      offer: {
        id: doc._id,
        title: doc.title,
        network: doc.network,
        grossPayoutInr: doc.grossPayoutInr,
        userRewardInr: doc.userRewardInr,
        isActive: doc.isActive,
      },
    })
  } catch (err) {
    console.error("Create offer error:", err)
    return NextResponse.json(
      { error: "Could not create offer." },
      { status: 500 }
    )
  }
}

export async function PATCH(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
  }
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const body = await req.json()
    const offerId = String(body.offerId || "").trim()
    const isActive = Boolean(body.isActive)

    if (!offerId) {
      return NextResponse.json({ error: "Missing offerId." }, { status: 400 })
    }

    const db = await getDb()
    await db
      .collection<AffiliateOfferDoc>("affiliate_offers")
      .updateOne(
        { _id: offerId },
        { $set: { isActive, updatedAt: new Date() } }
      )

    return NextResponse.json({ ok: true, isActive })
  } catch {
    return NextResponse.json(
      { error: "Could not update offer." },
      { status: 500 }
    )
  }
}
