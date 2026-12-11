import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "악곡 상수표 & 내 기록 검색",
  description:
    "CHUNITHM 전체 수록곡의 난이도별 세부 보면 상수, 신곡(NEW)·버전별 필터, 한국어 별칭 검색 및 개인 기록 조회",
  alternates: {
    canonical: "/songs",
  },
  openGraph: {
    title: "악곡 상수표 & 내 기록 검색 | CHUNITHM SHIFT",
    description:
      "CHUNITHM 전체 수록곡의 난이도별 세부 보면 상수, 신곡(NEW)·버전별 필터 및 한국어 별칭 검색",
  },
};

export default function SongsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
