import crypto from "crypto"
import { type ClientSession } from "mongodb"
import {
  generateDefaultClientSeed,
  generateServerSeed,
  sha256Hex,
} from "@/lib/game-fairness"
import {
  type GameRoundDoc,
  getDb,
  type UserFairnessSeedDoc,
  withMongoTx,
} from "@/lib/mongodb"

export async function getOrCreateActiveFairnessSeed(
  userId: string,
  session?: ClientSession
): Promise<UserFairnessSeedDoc> {
  const db = await getDb()
  const col = db.collection<UserFairnessSeedDoc>("user_fairness_seeds")

  const existing = await col.findOne(
    { userId, active: true },
    { session }
  )
  if (existing) return existing

  const serverSeed = generateServerSeed()
  const doc: UserFairnessSeedDoc = {
    _id: crypto.randomUUID(),
    userId,
    serverSeed,
    serverSeedHash: sha256Hex(serverSeed),
    clientSeed: generateDefaultClientSeed(),
    nonce: 0,
    active: true,
    revealedAt: null,
    createdAt: new Date(),
  }

  await col.insertOne(doc, { session })
  return doc
}

export async function updateActiveClientSeed(params: {
  userId: string
  clientSeed: string
}): Promise<{ ok: true; clientSeed: string } | { ok: false; error: string }> {
  const clean = params.clientSeed.trim()
  if (!/^[a-zA-Z0-9_-]{3,32}$/.test(clean)) {
    return {
      ok: false,
      error:
        "Client seed must be 3–32 characters (letters, numbers, _ or -).",
    }
  }

  await getOrCreateActiveFairnessSeed(params.userId)
  const db = await getDb()
  await db
    .collection<UserFairnessSeedDoc>("user_fairness_seeds")
    .updateOne(
      { userId: params.userId, active: true },
      { $set: { clientSeed: clean } }
    )

  return { ok: true, clientSeed: clean }
}

export async function rotateUserFairnessSeed(userId: string): Promise<
  | {
    ok: true
    revealedPrevious: {
      serverSeed: string
      serverSeedHash: string
      clientSeed: string
      nonceCount: number
    } | null
    activeSeed: {
      serverSeedHash: string
      clientSeed: string
      nonce: number
    }
  }
  | { ok: false; error: string }
> {
  return withMongoTx(async (db, session) => {
    const activeRound = await db
      .collection<GameRoundDoc>("game_rounds")
      .findOne(
        { userId, status: "active" },
        { session, projection: { _id: 1, game: 1 } }
      )

    if (activeRound) {
      return {
        ok: false,
        error:
          "Finish or cash out your active game round before rotating your seed pair.",
      }
    }

    const col = db.collection<UserFairnessSeedDoc>("user_fairness_seeds")
    const now = new Date()

    const previous = await col.findOneAndUpdate(
      { userId, active: true },
      { $set: { active: false, revealedAt: now } },
      { session, returnDocument: "before" }
    )

    const newServerSeed = generateServerSeed()
    const nextSeed: UserFairnessSeedDoc = {
      _id: crypto.randomUUID(),
      userId,
      serverSeed: newServerSeed,
      serverSeedHash: sha256Hex(newServerSeed),
      clientSeed: generateDefaultClientSeed(),
      nonce: 0,
      active: true,
      revealedAt: null,
      createdAt: now,
    }

    await col.insertOne(nextSeed, { session })

    return {
      ok: true,
      revealedPrevious: previous
        ? {
          serverSeed: previous.serverSeed,
          serverSeedHash: previous.serverSeedHash,
          clientSeed: previous.clientSeed,
          nonceCount: previous.nonce,
        }
        : null,
      activeSeed: {
        serverSeedHash: nextSeed.serverSeedHash,
        clientSeed: nextSeed.clientSeed,
        nonce: nextSeed.nonce,
      },
    }
  })
}
