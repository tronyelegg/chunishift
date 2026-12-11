import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "사진관 — Best 30 / New 20 이미지 생성",
  description:
    "CHUNITHM Best 30 & New 20 레이팅 기록을 고해상도 PNG 이미지로 저장하고 공유하세요",
  alternates: {
    canonical: "/export",
  },
  openGraph: {
    title: "사진관 — Best 30 / New 20 이미지 생성 | CHUNITHM SHIFT",
    description:
      "CHUNITHM Best 30 & New 20 레이팅 기록을 고해상도 PNG 이미지로 저장하고 공유하세요",
  },
};

export default function ExportLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
