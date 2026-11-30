import { createClient } from "@supabase/supabase-js"

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!

export const isServiceRoleConfigured = Boolean(serviceRoleKey)

/**
 * Server-side Supabase client.
 * Prefers SUPABASE_SERVICE_ROLE_KEY (required once RLS is enabled in production)
 * and falls back to the publishable key only when service role isn't set yet.
 */
export const supabase = createClient(
  supabaseUrl,
  serviceRoleKey || publishableKey,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  }
)

/** Conservative video reward helper kept for legacy video tasks (₹6/hour). */
export function calculateEarning(durationSeconds: number): number {
  const amount = (durationSeconds / 3600) * 6
  return Math.round(amount * 100) / 100
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
}
