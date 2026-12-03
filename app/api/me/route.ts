import { NextResponse } from "next/server"
import { getSession, SESSION_COOKIE_NAME } from "@/lib/auth"
import { areWithdrawalsLocked, isNewUserBetaBonusEnabled } from "@/lib/earn"
import { getDb, type UserDoc } from "@/lib/mongodb"

function getBetaFlags() {
  return {
    betaBonusEnabled: isNewUserBetaBonusEnabled(),
    withdrawalsLocked: areWithdrawalsLocked(),
  }
}

function unauthorizedResponse() {
  const res = NextResponse.json(
    { user: null, betaConfig: getBetaFlags() },
    { status: 401 }
  )
  res.cookies.delete(SESSION_COOKIE_NAME)
  return res
}

export async function GET() {
  const session = await getSession()
  if (!session) {
    return unauthorizedResponse()
  }

  try {
    const db = await getDb()
    const user = await db
      .collection<UserDoc>("users")
      .findOne({ _id: session.userId })

    if (!user || user.status === "suspended") {
      return unauthorizedResponse()
    }

    return NextResponse.json({
      betaConfig: getBetaFlags(),
      user: {
        id: user._id,
        username: user.username,
        balance: Number(user.balance || 0),
        total_earned: Number(user.totalEarned || 0),
        total_withdrawn: Number(user.totalWithdrawn || 0),
      },
    })
  } catch {
    return NextResponse.json(
      { user: null, betaConfig: getBetaFlags() },
      { status: 500 }
    )
  }
}
