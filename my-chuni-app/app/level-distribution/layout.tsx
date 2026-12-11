import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "레벨별 달성률 분포 & 상수 일람",
  description:
    "CHUNITHM 레벨 11~15+ 구간별 채보 달성률 매트릭스와 세부 상수별 달성 현황",
  alternates: {
    canonical: "/level-distribution",
  },
  openGraph: {
    title: "레벨별 달성률 분포 & 상수 일람 | CHUNITHM SHIFT",
    description:
      "CHUNITHM 레벨 11~15+ 구간별 채보 달성률 매트릭스와 세부 상수별 달성 현황",
  },
};

export default function LevelDistributionLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
