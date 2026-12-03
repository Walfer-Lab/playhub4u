import {
  type GameRoundDoc,
  type AviatorBetDoc,
  type UserDoc,
  type UserGamingControlDoc,
  getDb,
} from "@/lib/mongodb"

declare global {
  var _ageVerifiedUsers: Set<string> | undefined
}

function getAgeVerifiedCache(): Set<string> {
  if (!globalThis._ageVerifiedUsers) {
    globalThis._ageVerifiedUsers = new Set<string>()
  }
  return globalThis._ageVerifiedUsers
}

export function markUserAgeVerifiedCache(userId: string): void {
  getAgeVerifiedCache().add(userId)
}

export async function getUserAgeVerification(
  userId: string
): Promise<{ ageVerified: boolean }> {
  const cache = getAgeVerifiedCache()
  if (cache.has(userId)) {
    return { ageVerified: true }
  }

  const db = await getDb()
  const doc = await db
    .collection<UserGamingControlDoc>("user_gaming_controls")
    .findOne({ _id: userId }, { projection: { ageVerified: 1 } })

  const verified = Boolean(doc?.ageVerified)
  if (verified) cache.add(userId)

  return { ageVerified: verified }
}

export async function assertResponsibleToBet(params: {
  userId: string
  betAmountInr?: number
}): Promise<
  | { ok: true }
  | { ok: false; status: number; error: string; code?: string }
> {
  const db = await getDb()
  const cache = getAgeVerifiedCache()
  const windowStart = new Date(Date.now() - 10_000)

  const [user, controls, recentMines, recentAviator] = await Promise.all([
    db
      .collection<UserDoc>("users")
      .findOne(
        { _id: params.userId },
        { projection: { status: 1, balance: 1 } }
      ),
    cache.has(params.userId)
      ? Promise.resolve({ ageVerified: true } as UserGamingControlDoc)
      : db
          .collection<UserGamingControlDoc>("user_gaming_controls")
          .findOne({ _id: params.userId }, { projection: { ageVerified: 1 } }),
    db
      .collection<GameRoundDoc>("game_rounds")
      .countDocuments({ userId: params.userId, createdAt: { $gte: windowStart } }),
    db
      .collection<AviatorBetDoc>("aviator_bets")
      .countDocuments({ userId: params.userId, createdAt: { $gte: windowStart } }),
  ])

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

  if (!controls?.ageVerified) {
    return {
      ok: false,
      status: 403,
      error: "Please confirm that you are 18 years or older before playing.",
      code: "requires_attestation",
    }
  }
  cache.add(params.userId)

  if (
    params.betAmountInr !== undefined &&
    Math.round(Number(user.balance || 0) * 100) / 100 < params.betAmountInr
  ) {
    return {
      ok: false,
      status: 400,
      error: "Insufficient wallet balance for this bet.",
    }
  }

  if (recentMines + recentAviator >= 12) {
    return {
      ok: false,
      status: 429,
      error: "Slow down — too many rapid bets placed. Please wait a few seconds.",
    }
  }

  return { ok: true }
}
