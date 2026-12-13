import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "灣仔霓虹彈珠台 3D · Wan Chai Neon Pinball 3D",
  description:
    "雨夜灣仔霓虹街頭 3D 彈珠台：中銀鋼軌鎖球、天星小輪 Jackpot、九巴後巷高分區、五塊霓虹招牌升到 5x。A cel-shaded 3D pinball diorama set on a rainy Wan Chai neon street, built with Three.js and cannon-es.",
  applicationName: "Wan Chai Neon Pinball 3D",
  authors: [{ name: "Jacky", url: "https://github.com/jackyson123" }],
  keywords: [
    "灣仔",
    "Wan Chai",
    "香港",
    "Hong Kong",
    "pinball",
    "彈珠台",
    "3D game",
    "Three.js",
    "cannon-es",
    "Next.js",
    "neon",
    "arcade",
  ],
  openGraph: {
    title: "灣仔霓虹彈珠台 3D · Wan Chai Neon Pinball 3D",
    description: "雨夜灣仔，鋼珠、霓虹、三球齊發。A 3D pinball diorama of neon Wan Chai.",
    type: "website",
    locale: "zh_HK",
    images: ["/og.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: "灣仔霓虹彈珠台 3D",
    description: "雨夜灣仔，鋼珠、霓虹、三球齊發。",
    images: ["/og.png"],
  },
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#050a12",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant-HK">
      <body>{children}</body>
    </html>
  );
}
