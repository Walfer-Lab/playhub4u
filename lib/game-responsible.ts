import {
  type GameRoundDoc,
  type AviatorBetDoc,
  type UserDoc,
  type UserGamingControlDoc,
  getDb,
} from "@/lib/mongodb"

export async function getUserAgeVerification(
  userId: string
): Promise<{ ageVerified: boolean }> {
  const db = await getDb()
  const doc = await db
    .collection<UserGamingControlDoc>("user_gaming_controls")
    .findOne({ _id: userId })

  return {
    ageVerified: Boolean(doc?.ageVerified),
  }
}

export async function assertResponsibleToBet(params: {
  userId: string
  betAmountInr?: number
}): Promise<
  | { ok: true }
  | { ok: false; status: number; error: string; code?: string }
> {
  const db = await getDb()
  const user = await db
    .collection<UserDoc>("users")
    .findOne({ _id: params.userId })

  if (!user) {
    return {
      ok: false,
      status: 401,
      error: "User account not found.",
    }
  }

  if (user.status === "suspended") {
    return {
      ok: false,
      status: 403,
      error: "Your account is suspended from placing bets.",
    }
  }

  // Anti-spam rate limit: max 12 bets per 10 seconds across Mines & Aviator
  const windowStart = new Date(Date.now() - 10_000)
  const [recentMines, recentAviator] = await Promise.all([
    db
      .collection<GameRoundDoc>("game_rounds")
      .countDocuments({ userId: params.userId, createdAt: { $gte: windowStart } }),
    db
      .collection<AviatorBetDoc>("aviator_bets")
      .countDocuments({ userId: params.userId, createdAt: { $gte: windowStart } }),
  ])

  if (recentMines + recentAviator >= 12) {
    return {
      ok: false,
      status: 429,
      error: "Slow down — too many rapid bets placed. Please wait a few seconds.",
    }
  }

  const controls = await db
    .collection<UserGamingControlDoc>("user_gaming_controls")
    .findOne({ _id: params.userId })

  if (!controls?.ageVerified) {
    return {
      ok: false,
      status: 403,
      error: "Please confirm that you are 18 years or older before playing.",
      code: "requires_attestation",
    }
  }

  return { ok: true }
}
