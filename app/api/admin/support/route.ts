import { NextResponse } from "next/server"
import { getAdminSession } from "@/lib/auth"
import { listAdminSupportThreads } from "@/lib/support"

export async function GET(req: Request) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const { searchParams } = new URL(req.url)
    const status = searchParams.get("status") || "open"
    const q = searchParams.get("q") || ""
    const data = await listAdminSupportThreads({ status, q })
    return NextResponse.json(data)
  } catch (err) {
    console.error("Admin support list error:", err)
    return NextResponse.json(
      { error: "Could not load support conversations." },
      { status: 500 }
    )
  }
}
