export const USD_TO_INR_RATE = Number(process.env.USD_TO_INR_RATE || 84)

/**
 * Unit economics split:
 * - User receives 55% of gross advertiser payout
 * - Platform retains 45% gross margin (10% of user share funds referrals when applicable)
 */
export const USER_REVENUE_SHARE = 0.55
export const REFERRAL_COMMISSION_RATE = 0.1
export const MIN_WITHDRAWAL_INR = 50
export const MAX_DAILY_PAID_VIDEOS = 5
export const MAX_SINGLE_POSTBACK_USD = 250
export const MAX_SINGLE_OFFER_INR = 2500

export const DAILY_STREAK_REWARDS = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 3.0] as const

export interface RevenueSplit {
  grossUsd: number
  grossInr: number
  userRewardInr: number
  platformProfitInr: number
}

export function calculateRevenueSplit(
  grossUsd: number,
  share = USER_REVENUE_SHARE
): RevenueSplit {
  const safeUsd = Math.max(0, Number.isFinite(grossUsd) ? grossUsd : 0)
  const grossInr = Math.round(safeUsd * USD_TO_INR_RATE * 100) / 100
  const userRewardInr = Math.floor(grossInr * share * 100) / 100
  const platformProfitInr = Math.max(
    0,
    Math.round((grossInr - userRewardInr) * 100) / 100
  )

  return {
    grossUsd: Math.round(safeUsd * 10000) / 10000,
    grossInr,
    userRewardInr,
    platformProfitInr,
  }
}

export function calculateInrRevenueSplit(
  grossInrInput: number,
  share = USER_REVENUE_SHARE
): RevenueSplit {
  const safeInr = Math.max(
    0,
    Math.round((Number.isFinite(grossInrInput) ? grossInrInput : 0) * 100) / 100
  )
  const userRewardInr = Math.floor(safeInr * share * 100) / 100
  const platformProfitInr = Math.max(
    0,
    Math.round((safeInr - userRewardInr) * 100) / 100
  )
  const grossUsd =
    USD_TO_INR_RATE > 0
      ? Math.round((safeInr / USD_TO_INR_RATE) * 10000) / 10000
      : 0

  return {
    grossUsd,
    grossInr: safeInr,
    userRewardInr,
    platformProfitInr,
  }
}

export function usdToUserInr(grossUsd: number): number {
  return calculateRevenueSplit(grossUsd).userRewardInr
}

export function maskUsername(username: string): string {
  const clean = username.trim()
  if (clean.length <= 2) return `${clean[0] || "u"}***`
  return `${clean.slice(0, 2)}***${clean.slice(-1)}`
}

/** Conservative video reward helper (₹1.20/hour = ₹0.02 per 60s video, safely below India CPM). */
export function calculateEarning(durationSeconds: number): number {
  const amount = (durationSeconds / 3600) * 1.2
  return Math.round(amount * 100) / 100
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
}
