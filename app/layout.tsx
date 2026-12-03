import type { Metadata } from "next";
import { Geist, Plus_Jakarta_Sans, Fredoka, Space_Grotesk } from "next/font/google";
import { Analytics } from '@vercel/analytics/next';
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://playhub4u.win"),
  title: "playhub4u — Provably Fair Casino Games & UPI Wallet",
  description:
    "Play server-authoritative Mines and Aviator games on playhub4u, verify HMAC-SHA256 seeds, view ledger history, and withdraw via UPI starting at ₹50.",
  openGraph: {
    title: "playhub4u — Provably Fair Casino Games & UPI Wallet",
    description:
      "Play server-authoritative Mines and Aviator games on playhub4u, verify HMAC-SHA256 seeds, view ledger history, and withdraw via UPI starting at ₹50.",
    url: "https://playhub4u.win",
    siteName: "playhub4u",
    type: "website",
  },
};

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const fredoka = Fredoka({
  variable: "--font-fredoka",
  subsets: ["latin"],
});

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space",
  subsets: ["latin"],
});

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${plusJakarta.variable} ${fredoka.variable} ${spaceGrotesk.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
