import type { Metadata } from "next";
import { Geist, Plus_Jakarta_Sans, Fredoka, Space_Grotesk } from "next/font/google";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://playhub4u.win"),
  title: "playhub4u — Paid Surveys, App Offers & UPI Rewards",
  description:
    "Complete verified surveys, app offers, and daily check-in streaks on playhub4u, and withdraw your earnings via UPI starting at ₹50.",
  openGraph: {
    title: "playhub4u — Paid Surveys, App Offers & UPI Rewards",
    description:
      "Complete verified surveys, app offers, and daily check-in streaks on playhub4u, and withdraw your earnings via UPI starting at ₹50.",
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
        <div
          hidden
          dangerouslySetInnerHTML={{
            __html: "<!--mylead - verification: 995aa70a25e31c03ff82192ddbe6ac02-->",
          }}
        />
        {children}
      </body>
    </html>
  );
}
