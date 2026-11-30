"use client"

import { useMemo } from "react"
import QRCode from "qrcode"

interface ReferralQRProps {
  url: string
  size?: number
}

export default function ReferralQR({ url, size = 192 }: ReferralQRProps) {
  const modules = useMemo(() => {
    if (!url) return null
    const qr = QRCode.create(url, { errorCorrectionLevel: "H" })
    return qr.modules
  }, [url])

  if (!modules) return null

  const count = modules.size
  const pad = 2
  const total = count + pad * 2
  const center = total / 2
  const cutoutRadius = count * 0.16

  const dots: { x: number; y: number }[] = []
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (!modules.get(r, c)) continue
      const x = c + pad + 0.5
      const y = r + pad + 0.5
      if (
        Math.abs(x - center) < cutoutRadius &&
        Math.abs(y - center) < cutoutRadius
      ) {
        continue
      }
      dots.push({ x, y })
    }
  }

  const logoSize = cutoutRadius * 1.65
  const logoX = center - logoSize / 2
  const logoY = center - logoSize / 2

  return (
    <div className="inline-flex flex-col items-center rounded-2xl border border-slate-800 bg-slate-900/90 p-3 shadow-md">
      <div className="rounded-xl overflow-hidden bg-slate-50 p-1">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${total} ${total}`}
          role="img"
          aria-label="Referral QR Code"
        >
          <rect width={total} height={total} rx={2} fill="#F8FAFC" />

          {dots.map((dot, idx) => (
            <circle
              key={idx}
              cx={dot.x}
              cy={dot.y}
              r={0.42}
              fill="#0F172A"
            />
          ))}

          {/* Centered playhub4u emblem */}
          <rect
            x={logoX}
            y={logoY}
            width={logoSize}
            height={logoSize}
            rx={logoSize * 0.28}
            fill="#4F46E5"
          />
          <polygon
            points={`${center - logoSize * 0.16},${center - logoSize * 0.24} ${
              center + logoSize * 0.24
            },${center} ${center - logoSize * 0.16},${
              center + logoSize * 0.24
            }`}
            fill="#FFFFFF"
          />
        </svg>
      </div>
    </div>
  )
}
