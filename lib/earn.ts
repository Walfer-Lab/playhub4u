export const USD_TO_INR_RATE = Number(process.env.USD_TO_INR_RATE || 84)

/**
 * Unit economics split:
 * - User receives 55% of gross advertiser payout
 * - Platform retains 45% gross margin (10% of user share funds referrals when applicable)
 */
export const USER_REVENUE_SHARE = 0.55
export const REFERRAL_COMMISSION_RATE = 0.1
export const MIN_WITHDRAWAL_INR = 50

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

export function usdToUserInr(grossUsd: number): number {
  return calculateRevenueSplit(grossUsd).userRewardInr
}

export function maskUsername(username: string): string {
  const clean = username.trim()
  if (clean.length <= 2) return `${clean[0] || "u"}***`
  return `${clean.slice(0, 2)}***${clean.slice(-1)}`
}
