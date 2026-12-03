import { NextResponse } from "next/server"

export async function parseJsonBody<T = Record<string, unknown>>(
  req: Request
): Promise<{ ok: true; body: T } | { ok: false; response: NextResponse }> {
  try {
    const body = (await req.json()) as T
    if (!body || typeof body !== "object") {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Invalid JSON payload." },
          { status: 400 }
        ),
      }
    }
    return { ok: true, body }
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Malformed JSON request." },
        { status: 400 }
      ),
    }
  }
}

export function gameServerErrorResponse(routeLabel: string, err: unknown): NextResponse {
  console.error(`[${routeLabel}] unexpected error:`, err)
  const detail =
    process.env.NODE_ENV === "development" && err instanceof Error
      ? ` (${err.message})`
      : ""
  return NextResponse.json(
    { error: `Server error processing request.${detail}` },
    { status: 500 }
  )
}
