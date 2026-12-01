export interface DeviceFingerprintInput {
  fpHash: string
  platform: string
  timezone: string
  screenRes: string
}

export async function collectDeviceFingerprint(): Promise<DeviceFingerprintInput | null> {
  if (typeof window === "undefined") return null

  try {
    const nav = navigator as Navigator & { deviceMemory?: number }
    const timezone =
      Intl.DateTimeFormat().resolvedOptions().timeZone || "unknown"
    const screenRes = `${window.screen?.width || 0}x${window.screen?.height || 0}x${window.screen?.colorDepth || 0}`
    const platform = nav.platform || "unknown"
    const lang = nav.language || "en"
    const cores = String(nav.hardwareConcurrency || 0)
    const memory = String(nav.deviceMemory || 0)

    let canvasTag = ""
    try {
      const canvas = document.createElement("canvas")
      canvas.width = 180
      canvas.height = 36
      const ctx = canvas.getContext("2d")
      if (ctx) {
        ctx.textBaseline = "top"
        ctx.font = "14px Arial"
        ctx.fillStyle = "#4f46e5"
        ctx.fillText("playhub4u-fp", 4, 4)
        canvasTag = canvas.toDataURL().slice(-48)
      }
    } catch {
      canvasTag = ""
    }

    const rawSignal = [
      nav.userAgent || "",
      platform,
      lang,
      timezone,
      screenRes,
      cores,
      memory,
      canvasTag,
    ].join("|")

    const encoded = new TextEncoder().encode(rawSignal)
    const digest = await crypto.subtle.digest("SHA-256", encoded)
    const fpHash = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")

    return {
      fpHash,
      platform,
      timezone,
      screenRes,
    }
  } catch {
    return null
  }
}
