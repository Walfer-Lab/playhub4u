import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { supabase } from "@/lib/supabase"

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

    if (!upiId || !upiId.includes("@") || upiId.length < 5) {
      return NextResponse.json(
        { error: "Please enter a valid UPI ID (e.g. name@upi)." },
        { status: 400 }
      )
    }

    const { data: user, error: userError } = await supabase
      .from("users")
      .select("balance")
      .eq("id", session.userId)
      .single()

    if (userError || !user) {
      return NextResponse.json({ error: "User not found." }, { status: 404 })
    }

    const balance = Number(user.balance)
    if (balance < 1000) {
      return NextResponse.json(
        { error: "Minimum withdrawal amount is ₹1,000." },
        { status: 400 }
      )
    }

    const { data: updatedUser, error: updateError } = await supabase
      .from("users")
      .update({ balance: 0 })
      .eq("id", session.userId)
      .gte("balance", 1000)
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
      console.error("Withdrawal insert error:", insertError)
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
