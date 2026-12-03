export const MIN_WITHDRAWAL_INR = 50
export const NEW_USER_BETA_BONUS_INR = 500

export const DAILY_STREAK_REWARDS = [2, 4, 8, 16, 32, 64, 128] as const

export function isNewUserBetaBonusEnabled(): boolean {
  const raw = process.env.ENABLE_NEW_USER_BETA_BONUS?.trim().toLowerCase()
  return raw === "true" || raw === "1" || raw === "yes"
}

export function areWithdrawalsLocked(): boolean {
  const raw = process.env.WITHDRAWALS_LOCKED?.trim().toLowerCase()
  return raw !== "false" && raw !== "0" && raw !== "no"
}

export function maskUsername(username: string): string {
  const clean = username.trim()
  if (clean.length <= 2) return `${clean[0] || "u"}***`
  return `${clean.slice(0, 2)}***${clean.slice(-1)}`
}
