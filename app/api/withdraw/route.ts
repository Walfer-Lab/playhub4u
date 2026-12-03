import { NextResponse } from "next/server"
import { getSession, isSameOriginRequest } from "@/lib/auth"
import { getClientIp } from "@/lib/crypto-vault"
import { recordSecuritySignal, requestUpiWithdrawal } from "@/lib/db-ops"
import { areWithdrawalsLocked, MIN_WITHDRAWAL_INR } from "@/lib/earn"
import type { DeviceFingerprintInput } from "@/lib/fingerprint"
import { getDb, type UserDoc, type WithdrawalDoc } from "@/lib/mongodb"

const UPI_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/

function parseFingerprint(raw: unknown): DeviceFingerprintInput | null {
  if (!raw || typeof raw !== "object") return null
  const obj = raw as Record<string, unknown>
  if (typeof obj.fpHash !== "string" || !/^[a-f0-9]{64}$/i.test(obj.fpHash)) {
    return null
  }
  return {
    fpHash: obj.fpHash.toLowerCase(),
    platform: String(obj.platform || "unknown"),
    timezone: String(obj.timezone || "unknown"),
    screenRes: String(obj.screenRes || "unknown"),
  }
}

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  if (areWithdrawalsLocked()) {
    return NextResponse.json(
      {
        error:
          "Withdrawals are currently locked during the Beta phase. Continue playing and collecting winnings — withdrawals will unlock at official launch.",
      },
      { status: 403 }
    )
  }

  const db = await getDb()
  const [user, withdrawals] = await Promise.all([
    db
      .collection<UserDoc>("users")
      .findOne({ _id: session.userId }, { projection: { balance: 1 } }),
    db
      .collection<WithdrawalDoc>("withdrawals")
      .find({ userId: session.userId })
      .sort({ createdAt: -1 })
      .toArray(),
  ])

  return NextResponse.json({
    balance: Number(user?.balance || 0),
    minWithdrawal: MIN_WITHDRAWAL_INR,
    withdrawalsLocked: areWithdrawalsLocked(),
    withdrawals: withdrawals.map((w) => ({
      id: w._id,
      amount: Number(w.amountInr),
      upi_id: w.upiIdMasked,
      status: w.status,
      created_at: w.createdAt.toISOString(),
    })),
  })
}

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
  }

  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  if (areWithdrawalsLocked()) {
    return NextResponse.json(
      {
        error:
          "Withdrawals are currently locked during the Beta phase. Continue playing and collecting winnings — withdrawals will unlock at official launch.",
      },
      { status: 403 }
    )
  }

  try {
    const body = await req.json()
    const upiId = String(body.upiId || "").trim()
    const fp = parseFingerprint(body.fp)

    if (!UPI_REGEX.test(upiId)) {
      return NextResponse.json(
        { error: "Please enter a valid UPI ID (e.g. name@okaxis)." },
        { status: 400 }
      )
    }

    const ip = getClientIp(req)
    await recordSecuritySignal({
      userId: session.userId,
      ip,
      fp,
    })

    const result = await requestUpiWithdrawal({
      userId: session.userId,
      upiId,
      minAmount: MIN_WITHDRAWAL_INR,
      ip,
      fpHash: fp?.fpHash || null,
    })

    if (!result.ok) {
      if (result.error === "upi_already_linked") {
        return NextResponse.json(
          { error: "This UPI ID is already linked to another account." },
          { status: 409 }
        )
      }
      if (result.error === "account_suspended") {
        return NextResponse.json(
          { error: "Your account is suspended and cannot withdraw." },
          { status: 403 }
        )
      }
      if (result.error === "account_flagged_review") {
        return NextResponse.json(
          {
            error:
              "Your account is under security review. Please wait for verification before withdrawing.",
          },
          { status: 403 }
        )
      }
      if (result.error === "pending_exists") {
        return NextResponse.json(
          { error: "You already have a pending withdrawal under review." },
          { status: 409 }
        )
      }
      if (result.error === "different_upi_bound") {
        return NextResponse.json(
          {
            error:
              "Your account is already bound to a different UPI ID for payout security.",
          },
          { status: 409 }
        )
      }
      if (result.error === "below_minimum") {
        return NextResponse.json(
          { error: `Minimum withdrawal amount is ₹${MIN_WITHDRAWAL_INR}.` },
          { status: 400 }
        )
      }
      return NextResponse.json({ error: "User not found." }, { status: 404 })
    }

    return NextResponse.json({
      ok: true,
      withdrawal: result.withdrawal,
      newBalance: result.newBalance,
    })
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 })
  }
}
