import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { MIN_WITHDRAWAL_INR } from "@/lib/earn"
import { supabase } from "@/lib/supabase"

const UPI_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const [{ data: user }, { data: withdrawals }] = await Promise.all([
    supabase
      .from("users")
      .select("balance")
      .eq("id", session.userId)
      .maybeSingle(),
    supabase
      .from("withdrawals")
      .select("id, amount, upi_id, status, created_at")
      .eq("user_id", session.userId)
      .order("created_at", { ascending: false }),
  ])

  return NextResponse.json({
    balance: Number(user?.balance || 0),
    minWithdrawal: MIN_WITHDRAWAL_INR,
    withdrawals: withdrawals || [],
  })
}

export async function POST(req: Request) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const body = await req.json()
    const upiId = String(body.upiId || "").trim()

    if (!UPI_REGEX.test(upiId)) {
      return NextResponse.json(
        { error: "Please enter a valid UPI ID (e.g. name@okaxis)." },
        { status: 400 }
      )
    }

    const { data, error } = await supabase.rpc("request_upi_withdrawal", {
      p_user_id: session.userId,
      p_upi_id: upiId,
      p_min_amount: MIN_WITHDRAWAL_INR,
    })

    if (!error && data) {
      if (!data.ok) {
        if (data.error === "below_minimum") {
          return NextResponse.json(
            {
              error: `Minimum withdrawal amount is ₹${MIN_WITHDRAWAL_INR}.`,
            },
            { status: 400 }
          )
        }
        return NextResponse.json({ error: "User not found." }, { status: 404 })
      }

      return NextResponse.json({
        ok: true,
        withdrawal: data.withdrawal,
        newBalance: Number(data.new_balance ?? 0),
      })
    }

    // Fallback if RPC hasn't been deployed to Supabase yet
    const { data: user, error: userError } = await supabase
      .from("users")
      .select("balance")
      .eq("id", session.userId)
      .single()

    if (userError || !user) {
      return NextResponse.json({ error: "User not found." }, { status: 404 })
    }

    const balance = Number(user.balance)
    if (balance < MIN_WITHDRAWAL_INR) {
      return NextResponse.json(
        { error: `Minimum withdrawal amount is ₹${MIN_WITHDRAWAL_INR}.` },
        { status: 400 }
      )
    }

    const { data: updatedUser, error: updateError } = await supabase
      .from("users")
      .update({ balance: 0 })
      .eq("id", session.userId)
      .gte("balance", MIN_WITHDRAWAL_INR)
      .select("balance")
      .maybeSingle()

    if (updateError || !updatedUser) {
      return NextResponse.json(
        { error: "Insufficient balance or concurrent request." },
        { status: 400 }
      )
    }

    const { data: withdrawal, error: insertError } = await supabase
      .from("withdrawals")
      .insert({
        user_id: session.userId,
        amount: balance,
        upi_id: upiId,
        status: "pending",
      })
      .select("id, amount, upi_id, status, created_at")
      .single()

    if (insertError || !withdrawal) {
      await supabase
        .from("users")
        .update({ balance })
        .eq("id", session.userId)
      return NextResponse.json(
        { error: "Could not submit withdrawal request." },
        { status: 500 }
      )
    }

    return NextResponse.json({
      ok: true,
      withdrawal,
      newBalance: 0,
    })
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 })
  }
}
