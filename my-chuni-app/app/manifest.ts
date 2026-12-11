import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CHUNITHM SHIFT — 레이팅 분석기 & 상수표",
    short_name: "CHUNISHIFT",
    description:
      "CHUNITHM Best 30 / New 20 레이팅 분석, 보면 상수표, 버전별 플레이트 통계 및 고화질 이미지 생성",
    start_url: "/",
    display: "standalone",
    background_color: "#090a0f",
    theme_color: "#090a0f",
    lang: "ko",
    icons: [
      {
        src: "/favicon.ico",
        sizes: "any",
        type: "image/x-icon",
      },
      {
        src: "/icon",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/apple-icon",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  };
}
