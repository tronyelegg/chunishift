import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: "#090a0f",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL("https://chunishift.vercel.app"),
  title: {
    default: "CHUNITHM SHIFT — 츄니즘 레이팅 분석기 & 보면 상수표",
    template: "%s | CHUNITHM SHIFT",
  },
  description:
    "CHUNITHM Best 30 / New 20 레이팅 분석, 목표 추천, 전체 악곡 보면 상수표, 버전별 플레이트 진행도 및 고화질 이미지 생성을 지원합니다.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "CHUNITHM SHIFT — 츄니즘 레이팅 분석기 & 보면 상수표",
    description:
      "CHUNITHM Best 30 / New 20 레이팅 분석, 목표 추천 및 고화질 기록 이미지 내보내기",
    url: "https://chunishift.vercel.app",
    siteName: "CHUNITHM SHIFT",
    locale: "ko_KR",
    type: "website",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "CHUNITHM SHIFT — Best 30 & New 20 Rating Analyzer",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "CHUNITHM SHIFT — 츄니즘 레이팅 분석기 & 보면 상수표",
    description:
      "CHUNITHM Best 30 / New 20 레이팅 분석 및 전체 악곡 보면 상수표",
    images: ["/og.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ko"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
