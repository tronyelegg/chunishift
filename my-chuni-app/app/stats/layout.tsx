import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "플레이 통계 & 버전별 플레이트 진행도",
  description:
    "CHUNITHM 레이팅 통계, 달성 랭크 분포, 클리어 램프(AJ/FC) 및 버전별 플레이트(극·장·신) 달성 현황",
  alternates: {
    canonical: "/stats",
  },
  openGraph: {
    title: "플레이 통계 & 버전별 플레이트 진행도 | CHUNITHM SHIFT",
    description:
      "CHUNITHM 레이팅 통계, 달성 랭크 분포 및 버전별 플레이트 달성 현황",
  },
};

export default function StatsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
