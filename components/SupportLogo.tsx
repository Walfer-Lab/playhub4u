import { useId } from "react"

interface SupportLogoProps {
  size?: number
  className?: string
  title?: string
}

/**
 * Brand mark: a headset wrapped around a speech bubble with three dots.
 * Drawn inline so it inherits `currentColor` and stays crisp at any size.
 */
export default function SupportLogo({
  size = 24,
  className,
  title,
}: SupportLogoProps) {
  const rawId = useId()
  const maskId = `support-logo-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`

  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      shapeRendering="geometricPrecision"
      {...(title
        ? { role: "img", "aria-label": title }
        : { "aria-hidden": true, focusable: false })}
    >
      <mask
        id={maskId}
        maskUnits="userSpaceOnUse"
        x="0"
        y="0"
        width="32"
        height="32"
      >
        <rect width="32" height="32" fill="#000" />
        <circle cx="16.2" cy="16.4" r="7.7" fill="#fff" />
        <path
          d="M10.4 21.5c-.4 1.6-1.2 3.3-2.4 4.7 1.9-.1 3.9-.8 5.7-1.8a7.7 7.7 0 0 1-3.3-2.9Z"
          fill="#fff"
        />
        <circle cx="13" cy="16.4" r="1.3" fill="#000" />
        <circle cx="16.6" cy="16.4" r="1.3" fill="#000" />
        <circle cx="20.2" cy="16.4" r="1.3" fill="#000" />
      </mask>

      <g fill="currentColor" stroke="currentColor">
        <path
          d="M5.8 18.4v-1.6a10.2 10.2 0 0 1 20.4 0v1.6"
          fill="none"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <rect x="3.2" y="15.8" width="4.8" height="8.6" rx="2.4" strokeWidth="0" />
        <rect x="24" y="15.8" width="4.8" height="8.6" rx="2.4" strokeWidth="0" />
        <path
          d="M26.4 24.1c0 2.9-2.6 4.9-5.7 4.9h-2.2"
          fill="none"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <rect
          x="0"
          y="0"
          width="32"
          height="32"
          mask={`url(#${maskId})`}
          strokeWidth="0"
        />
      </g>
    </svg>
  )
}