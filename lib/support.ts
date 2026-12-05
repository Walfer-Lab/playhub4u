import crypto from "crypto"
import type { Filter } from "mongodb"
import { hashIdentifier } from "@/lib/crypto-vault"
import {
  getDb,
  SUPPORT_TOPICS,
  type SupportMessageDoc,
  type SupportSenderType,
  type SupportThreadDoc,
  type SupportThreadStatus,
  type SupportTopic,
  type UserDoc,
  withMongoTx,
} from "@/lib/mongodb"

export { SUPPORT_TOPICS }

export const SUPPORT_TOPIC_LABELS: Record<SupportTopic, string> = {
  otp: "OTP / Login Issue",
  suspension: "Account Suspension",
  withdrawal: "Withdrawals & UPI",
  game: "Game Issue",
  account: "Account & Access",
  fairness: "Fairness & Seeds",
  other: "Other Question",
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const SUPPORT_MAX_MESSAGE_LENGTH = 2000
const SUPPORT_RATE_LIMIT = 10
const SUPPORT_RATE_WINDOW_MS = 60_000
const SUPPORT_MAX_MESSAGES_RETURNED = 100

const rateBuckets = new Map<string, number[]>()

/**
 * Sliding-window rate limit for support messages. Keeps memory bounded by
 * pruning expired timestamps on every check.
 */
export function consumeSupportRateLimit(
  key: string,
  limit = SUPPORT_RATE_LIMIT,
  windowMs = SUPPORT_RATE_WINDOW_MS
): boolean {
  const now = Date.now()
  const cutoff = now - windowMs
  const previous = rateBuckets.get(key) || []
  const recent = previous.filter((ts) => ts > cutoff)
  if (recent.length >= limit) {
    rateBuckets.set(key, recent)
    return false
  }
  recent.push(now)
  rateBuckets.set(key, recent)
  if (rateBuckets.size > 5000) {
    for (const [bucketKey, timestamps] of rateBuckets) {
      if (!timestamps.some((ts) => ts > cutoff)) rateBuckets.delete(bucketKey)
    }
  }
  return true
}

export function sanitizeSupportBody(raw: unknown): string | null {
  if (typeof raw !== "string") return null
  const normalized = raw
    .replace(/\r\n?/g, "\n")
    // Strip control characters except tab/newline.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
  if (!normalized) return null
  if (normalized.length > SUPPORT_MAX_MESSAGE_LENGTH) return null
  return normalized
}

export function normalizeSupportTopic(raw: unknown): SupportTopic {
  return SUPPORT_TOPICS.includes(raw as SupportTopic)
    ? (raw as SupportTopic)
    : "other"
}

function supportPreview(body: string): string {
  return body.replace(/\s+/g, " ").trim().slice(0, 140)
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function iso(date: Date | null | undefined): string | null {
  return date instanceof Date ? date.toISOString() : null
}

export interface SupportThreadView {
  id: string
  topic: SupportTopic
  status: SupportThreadStatus
  messageCount: number
  lastMessageAt: string
  lastMessagePreview: string
  lastSenderType: SupportSenderType
  createdAt: string
  resolvedAt: string | null
  isGuest?: boolean
  email?: string
}

export interface AdminSupportThreadView extends SupportThreadView {
  userId: string
  username: string
  email: string
  unreadForAdmin: number
  isGuest: boolean
}

export interface SupportMessageView {
  id: string
  senderType: SupportSenderType
  senderName: string
  body: string
  createdAt: string
}

export interface SupportChatPayload {
  thread: SupportThreadView | null
  messages: SupportMessageView[]
  unreadForUser: number
}

export interface AdminSupportUserContext {
  id: string
  username: string
  email: string
  status: string
  balance: number
  riskScore: number
}

export interface AdminSupportPayload {
  thread: AdminSupportThreadView
  messages: SupportMessageView[]
  user: AdminSupportUserContext | null
}

export type SupportResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; status: number }

function serializeThread(thread: SupportThreadDoc): SupportThreadView {
  return {
    id: thread._id,
    topic: thread.topic,
    status: thread.status,
    messageCount: Number(thread.messageCount || 0),
    lastMessageAt: iso(thread.lastMessageAt) || new Date(0).toISOString(),
    lastMessagePreview: thread.lastMessagePreview || "",
    lastSenderType: thread.lastSenderType,
    createdAt: iso(thread.createdAt) || new Date(0).toISOString(),
    resolvedAt: iso(thread.resolvedAt),
    ...(thread.isGuest ? { isGuest: true, email: thread.email } : {}),
  }
}

export function serializeAdminThread(
  thread: SupportThreadDoc
): AdminSupportThreadView {
  return {
    ...serializeThread(thread),
    userId: thread.userId,
    username: thread.username,
    email: thread.email,
    unreadForAdmin: Number(thread.unreadForAdmin || 0),
    isGuest: Boolean(thread.isGuest),
  }
}

function serializeMessage(message: SupportMessageDoc): SupportMessageView {
  return {
    id: message._id,
    senderType: message.senderType,
    senderName: message.senderName,
    body: message.body,
    createdAt: iso(message.createdAt) || new Date(0).toISOString(),
  }
}

async function loadMessages(threadId: string): Promise<SupportMessageView[]> {
  const db = await getDb()
  const rows = await db
    .collection<SupportMessageDoc>("support_messages")
    .find({ threadId })
    .sort({ createdAt: -1 })
    .limit(SUPPORT_MAX_MESSAGES_RETURNED)
    .toArray()
  return rows.reverse().map(serializeMessage)
}

export async function getUserSupportChat(
  userId: string
): Promise<SupportChatPayload> {
  const db = await getDb()
  const thread = await db
    .collection<SupportThreadDoc>("support_threads")
    .findOne({ userId }, { sort: { lastMessageAt: -1 } })

  if (!thread) {
    return { thread: null, messages: [], unreadForUser: 0 }
  }

  return {
    thread: serializeThread(thread),
    messages: await loadMessages(thread._id),
    unreadForUser: Number(thread.unreadForUser || 0),
  }
}

export async function getUserSupportUnread(userId: string): Promise<number> {
  const db = await getDb()
  const rows = await db
    .collection<SupportThreadDoc>("support_threads")
    .find(
      { userId, unreadForUser: { $gt: 0 } },
      { projection: { unreadForUser: 1 } }
    )
    .toArray()
  return rows.reduce((total, row) => total + Number(row.unreadForUser || 0), 0)
}

export async function markUserSupportRead(userId: string): Promise<void> {
  const db = await getDb()
  const threads = await db
    .collection<SupportThreadDoc>("support_threads")
    .find({ userId }, { projection: { _id: 1 } })
    .toArray()
  if (threads.length === 0) return

  const now = new Date()
  await Promise.all([
    db
      .collection<SupportThreadDoc>("support_threads")
      .updateMany({ userId }, { $set: { unreadForUser: 0 } }),
    db
      .collection<SupportMessageDoc>("support_messages")
      .updateMany(
        {
          threadId: { $in: threads.map((thread) => thread._id) },
          senderType: { $ne: "user" },
          readByUserAt: null,
        },
        { $set: { readByUserAt: now } }
      ),
  ])
}

function guestStarterMessage(
  topic: SupportTopic,
  email: string,
  ticketShortId: string
): string {
  switch (topic) {
    case "otp":
      return `Ticket #${ticketShortId} created for ${email}. Please tell us what is happening with your OTP (for example: code not arriving, spam folder checked, or an error message). Never share an actual OTP code.`
    case "suspension":
      return `Ticket #${ticketShortId} created for ${email}. Please share your username (if known) and any details about the suspension notice so our team can review your account.`
    case "withdrawal":
      return `Ticket #${ticketShortId} created for ${email}. Please share your username, withdrawal amount, or UTR details so we can check your payout.`
    case "account":
      return `Ticket #${ticketShortId} created for ${email}. Please describe the login or account access issue you are facing.`
    default:
      return `Ticket #${ticketShortId} created for ${email}. Tell us how we can help — our team typically replies here within minutes.`
  }
}

export interface GuestTicketStartResult {
  chat: SupportChatPayload
  guestId: string
  email: string
}

export async function startGuestSupportTicket(input: {
  existingGuestId?: string | null
  email: unknown
  topic: unknown
  ip: string
  reset?: boolean
}): Promise<SupportResult<GuestTicketStartResult>> {
  if (!SUPPORT_TOPICS.includes(input.topic as SupportTopic)) {
    return {
      ok: false,
      error: "Please select what your issue is regarding first.",
      status: 400,
    }
  }
  const topic = input.topic as SupportTopic

  const email =
    typeof input.email === "string" ? input.email.trim().toLowerCase() : ""
  if (!EMAIL_REGEX.test(email) || email.length > 120) {
    return {
      ok: false,
      error: "Please enter a valid email address.",
      status: 400,
    }
  }

  if (
    !consumeSupportRateLimit(
      `guest-start:${hashIdentifier(`ip:${input.ip}`)}`,
      6,
      10 * 60_000
    )
  ) {
    return {
      ok: false,
      error: "Too many support tickets created recently. Please wait a few minutes.",
      status: 429,
    }
  }

  const db = await getDb()

  if (!input.reset && input.existingGuestId) {
    const existingOpen = await db
      .collection<SupportThreadDoc>("support_threads")
      .findOne(
        { userId: input.existingGuestId, email, status: "open" },
        { sort: { lastMessageAt: -1 } }
      )
    if (existingOpen) {
      return {
        ok: true,
        data: {
          chat: await getUserSupportChat(input.existingGuestId),
          guestId: input.existingGuestId,
          email,
        },
      }
    }
  }

  const guestId = `guest:${crypto.randomUUID()}`
  const threadId = crypto.randomUUID()
  const now = new Date()
  const replyAt = new Date(now.getTime() + 1)
  const topicLabel = SUPPORT_TOPIC_LABELS[topic]
  const openingBody = `Issue: ${topicLabel}\nEmail: ${email}`
  const starterBody = guestStarterMessage(topic, email, threadId.slice(0, 8))

  const thread: SupportThreadDoc = {
    _id: threadId,
    userId: guestId,
    username: "guest",
    email,
    topic,
    status: "open",
    isGuest: true,
    unreadForUser: 0,
    unreadForAdmin: 1,
    messageCount: 2,
    lastMessageAt: replyAt,
    lastMessagePreview: supportPreview(openingBody),
    lastSenderType: "user",
    createdAt: now,
    updatedAt: replyAt,
    resolvedAt: null,
  }

  const userOpeningMsg: SupportMessageDoc = {
    _id: crypto.randomUUID(),
    threadId,
    senderType: "user",
    senderId: guestId,
    senderName: email,
    body: openingBody,
    createdAt: now,
    readByUserAt: now,
    readByAdminAt: null,
  }

  const systemStarterMsg: SupportMessageDoc = {
    _id: crypto.randomUUID(),
    threadId,
    senderType: "system",
    senderId: "system",
    senderName: "playhub4u Support",
    body: starterBody,
    createdAt: replyAt,
    readByUserAt: now,
    readByAdminAt: now,
  }

  await withMongoTx(async (txDb, session) => {
    await txDb
      .collection<SupportThreadDoc>("support_threads")
      .insertOne(thread, { session })
    await txDb
      .collection<SupportMessageDoc>("support_messages")
      .insertMany([userOpeningMsg, systemStarterMsg], { session })
  })

  return {
    ok: true,
    data: {
      chat: await getUserSupportChat(guestId),
      guestId,
      email,
    },
  }
}

export async function sendUserSupportMessage(
  input: {
    userId: string
    username: string
    email?: string
    isGuest?: boolean
  },
  rawBody: unknown,
  rawTopic: unknown
): Promise<SupportResult<SupportChatPayload>> {
  const body = sanitizeSupportBody(rawBody)
  if (!body) {
    return {
      ok: false,
      error: `Message must be between 1 and ${SUPPORT_MAX_MESSAGE_LENGTH} characters.`,
      status: 400,
    }
  }

  if (!consumeSupportRateLimit(`user:${input.userId}`)) {
    return {
      ok: false,
      error: "You are sending messages too quickly. Please wait a minute.",
      status: 429,
    }
  }

  const db = await getDb()
  const now = new Date()
  const topic = normalizeSupportTopic(rawTopic)

  const existing = await db
    .collection<SupportThreadDoc>("support_threads")
    .findOne({ userId: input.userId }, { sort: { lastMessageAt: -1 } })

  const hasOpenThread = existing?.status === "open"
  const threadId = hasOpenThread
    ? existing!._id
    : crypto.randomUUID()

  const isGuest = Boolean(input.isGuest || existing?.isGuest)
  let email = existing?.email || input.email || ""
  if (!hasOpenThread && !isGuest) {
    const user = await db
      .collection<UserDoc>("users")
      .findOne(
        { _id: input.userId },
        { projection: { email: 1 } }
      )
    email = user?.email || email
  }

  const senderName = isGuest ? email || "Guest" : input.username

  const message: SupportMessageDoc = {
    _id: crypto.randomUUID(),
    threadId,
    senderType: "user",
    senderId: input.userId,
    senderName,
    body,
    createdAt: now,
    readByUserAt: now,
    readByAdminAt: null,
  }

  if (hasOpenThread) {
    await withMongoTx(async (txDb, session) => {
      await txDb
        .collection<SupportMessageDoc>("support_messages")
        .insertOne(message, { session })
      await txDb.collection<SupportThreadDoc>("support_threads").updateOne(
        { _id: threadId },
        {
          $inc: { messageCount: 1, unreadForAdmin: 1 },
          $set: {
            status: "open",
            unreadForUser: 0,
            lastMessageAt: now,
            lastMessagePreview: supportPreview(body),
            lastSenderType: "user",
            updatedAt: now,
          },
        },
        { session }
      )
    })
  } else {
    const thread: SupportThreadDoc = {
      _id: threadId,
      userId: input.userId,
      username: isGuest ? "guest" : input.username,
      email,
      topic: existing?.topic && isGuest ? existing.topic : topic,
      status: "open",
      ...(isGuest ? { isGuest: true } : {}),
      unreadForUser: 0,
      unreadForAdmin: 1,
      messageCount: 1,
      lastMessageAt: now,
      lastMessagePreview: supportPreview(body),
      lastSenderType: "user",
      createdAt: now,
      updatedAt: now,
      resolvedAt: null,
    }

    await withMongoTx(async (txDb, session) => {
      await txDb
        .collection<SupportThreadDoc>("support_threads")
        .insertOne(thread, { session })
      await txDb
        .collection<SupportMessageDoc>("support_messages")
        .insertOne(message, { session })
    })
  }

  return { ok: true, data: await getUserSupportChat(input.userId) }
}

export async function listAdminSupportThreads(options: {
  status?: string
  q?: string
}): Promise<{
  threads: AdminSupportThreadView[]
  openCount: number
  resolvedCount: number
  unreadTotal: number
}> {
  const db = await getDb()
  const filter: Filter<SupportThreadDoc> = {}

  if (options.status === "open" || options.status === "resolved") {
    filter.status = options.status
  }

  const query = (options.q || "").trim().slice(0, 80)
  if (query) {
    const regex = new RegExp(escapeRegex(query), "i")
    filter.$or = [
      { username: regex },
      { email: regex },
      { userId: regex },
      { _id: regex },
    ]
  }

  const [threads, openRows, resolvedCount] = await Promise.all([
    db
      .collection<SupportThreadDoc>("support_threads")
      .find(filter)
      .sort({ lastMessageAt: -1 })
      .limit(100)
      .toArray(),
    db
      .collection<SupportThreadDoc>("support_threads")
      .find(
        { status: "open" },
        { projection: { unreadForAdmin: 1 } }
      )
      .toArray(),
    db
      .collection<SupportThreadDoc>("support_threads")
      .countDocuments({ status: "resolved" }),
  ])

  const unreadTotal = openRows.reduce(
    (total, row) => total + Number(row.unreadForAdmin || 0),
    0
  )

  return {
    threads: threads.map(serializeAdminThread),
    openCount: openRows.length,
    resolvedCount,
    unreadTotal,
  }
}

export async function getAdminSupportThread(
  threadId: string,
  options?: { markRead?: boolean }
): Promise<AdminSupportPayload | null> {
  const db = await getDb()
  const thread = await db
    .collection<SupportThreadDoc>("support_threads")
    .findOne({ _id: threadId })
  if (!thread) return null

  const userProjection = {
    _id: 1,
    username: 1,
    email: 1,
    status: 1,
    balance: 1,
    riskScore: 1,
  } as const

  const shouldMarkRead =
    Boolean(options?.markRead) && Number(thread.unreadForAdmin || 0) > 0
  const now = new Date()

  const userQuery =
    thread.isGuest && thread.email
      ? { email: thread.email.trim().toLowerCase() }
      : { _id: thread.userId }

  const [messages, user] = await Promise.all([
    loadMessages(threadId),
    thread.isGuest && !thread.email
      ? Promise.resolve(null)
      : db
          .collection<UserDoc>("users")
          .findOne(userQuery, { projection: userProjection }),
    shouldMarkRead
      ? db
          .collection<SupportThreadDoc>("support_threads")
          .updateOne({ _id: threadId }, { $set: { unreadForAdmin: 0 } })
      : Promise.resolve(null),
    shouldMarkRead
      ? db
          .collection<SupportMessageDoc>("support_messages")
          .updateMany(
            {
              threadId,
              senderType: "user",
              readByAdminAt: null,
            },
            { $set: { readByAdminAt: now } }
          )
      : Promise.resolve(null),
  ])

  if (shouldMarkRead) {
    thread.unreadForAdmin = 0
  }

  return {
    thread: serializeAdminThread(thread),
    messages,
    user: user
      ? {
          id: user._id,
          username: user.username,
          email: user.email,
          status: user.status,
          balance: Number(user.balance || 0),
          riskScore: Number(user.riskScore || 0),
        }
      : null,
  }
}

export async function sendAdminSupportMessage(
  threadId: string,
  rawBody: unknown
): Promise<SupportResult<AdminSupportPayload>> {
  const body = sanitizeSupportBody(rawBody)
  if (!body) {
    return {
      ok: false,
      error: `Message must be between 1 and ${SUPPORT_MAX_MESSAGE_LENGTH} characters.`,
      status: 400,
    }
  }

  if (!consumeSupportRateLimit("admin", 60, SUPPORT_RATE_WINDOW_MS)) {
    return {
      ok: false,
      error: "Too many admin messages. Please slow down.",
      status: 429,
    }
  }

  const db = await getDb()
  const thread = await db
    .collection<SupportThreadDoc>("support_threads")
    .findOne({ _id: threadId })
  if (!thread) {
    return { ok: false, error: "Conversation not found.", status: 404 }
  }

  const now = new Date()
  const message: SupportMessageDoc = {
    _id: crypto.randomUUID(),
    threadId,
    senderType: "admin",
    senderId: "admin",
    senderName: "playhub4u Support",
    body,
    createdAt: now,
    readByUserAt: null,
    readByAdminAt: now,
  }

  await withMongoTx(async (txDb, session) => {
    await txDb
      .collection<SupportMessageDoc>("support_messages")
      .insertOne(message, { session })
    await txDb.collection<SupportThreadDoc>("support_threads").updateOne(
      { _id: threadId },
      {
        $inc: { messageCount: 1, unreadForUser: 1 },
        $set: {
          status: "open",
          unreadForAdmin: 0,
          lastMessageAt: now,
          lastMessagePreview: supportPreview(body),
          lastSenderType: "admin",
          updatedAt: now,
          resolvedAt: null,
        },
      },
      { session }
    )
  })

  const payload = await getAdminSupportThread(threadId)
  if (!payload) {
    return { ok: false, error: "Conversation not found.", status: 404 }
  }
  return { ok: true, data: payload }
}

export async function deleteUserSupportThread(
  userId: string,
  threadId?: string
): Promise<SupportResult<{ deleted: true }>> {
  const db = await getDb()
  const thread = await db.collection<SupportThreadDoc>("support_threads").findOne(
    threadId ? { _id: threadId, userId } : { userId },
    { sort: { lastMessageAt: -1 } }
  )

  if (!thread) {
    return { ok: false, error: "Conversation not found.", status: 404 }
  }

  if (thread.status !== "resolved") {
    return {
      ok: false,
      error: "Resolve the conversation before deleting it.",
      status: 409,
    }
  }

  const deleted = await withMongoTx(async (txDb, session) => {
    const result = await txDb
      .collection<SupportThreadDoc>("support_threads")
      .deleteOne(
        { _id: thread._id, userId, status: "resolved" },
        { session }
      )
    if (result.deletedCount === 0) return false

    await txDb
      .collection<SupportMessageDoc>("support_messages")
      .deleteMany({ threadId: thread._id }, { session })
    return true
  })

  if (!deleted) {
    return {
      ok: false,
      error: "The conversation changed before it could be deleted. Try again.",
      status: 409,
    }
  }

  return { ok: true, data: { deleted: true } }
}

export async function deleteSupportThreadAsAdmin(
  threadId: string
): Promise<SupportResult<{ deleted: true }>> {
  const db = await getDb()
  const thread = await db
    .collection<SupportThreadDoc>("support_threads")
    .findOne({ _id: threadId })

  if (!thread) {
    return { ok: false, error: "Conversation not found.", status: 404 }
  }

  if (thread.status !== "resolved") {
    return {
      ok: false,
      error: "Resolve the conversation before deleting it.",
      status: 409,
    }
  }

  const deleted = await withMongoTx(async (txDb, session) => {
    const result = await txDb
      .collection<SupportThreadDoc>("support_threads")
      .deleteOne({ _id: threadId, status: "resolved" }, { session })
    if (result.deletedCount === 0) return false

    await txDb
      .collection<SupportMessageDoc>("support_messages")
      .deleteMany({ threadId }, { session })
    return true
  })

  if (!deleted) {
    return {
      ok: false,
      error: "The conversation changed before it could be deleted. Try again.",
      status: 409,
    }
  }

  return { ok: true, data: { deleted: true } }
}

export async function setSupportThreadStatus(
  threadId: string,
  status: SupportThreadStatus
): Promise<SupportResult<AdminSupportPayload>> {
  const db = await getDb()
  const now = new Date()
  const updated = await db
    .collection<SupportThreadDoc>("support_threads")
    .findOneAndUpdate(
      { _id: threadId },
      {
        $set: {
          status,
          updatedAt: now,
          resolvedAt: status === "resolved" ? now : null,
          ...(status === "resolved" ? { unreadForAdmin: 0 } : {}),
        },
      },
      { returnDocument: "after" }
    )

  if (!updated) {
    return { ok: false, error: "Conversation not found.", status: 404 }
  }

  const payload = await getAdminSupportThread(threadId)
  if (!payload) {
    return { ok: false, error: "Conversation not found.", status: 404 }
  }
  return { ok: true, data: payload }
}
