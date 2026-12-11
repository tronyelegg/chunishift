export interface ChangelogItem {
  date: string;
  version: string;
  tag: "웹" | "분석" | "공유" | "DB";
  summary: string;
}

export const CHANGELOG_ITEMS: ChangelogItem[] = [
  {
    date: "2026. 12. 11.",
    version: "v1.3.0",
    tag: "분석",
    summary:
      "샘플 프로필 미리보기, 레이팅 +0.01 목표 분석 엔진, 버전·신곡(NEW) 필터, URL 공유, 공개 프로필(/u/핸들), 버전별 플레이트 진행도 및 PWA 설치를 추가했습니다.",
  },
  {
    date: "2026. 12. 11.",
    version: "v1.2.5",
    tag: "웹",
    summary:
      "대시보드 레이팅 탭을 BEST 30(상단)과 NEW 20(하단)으로 분리하고, 상수표·분포·대시보드에서 전체 플레이 기록 검색이 가능해졌습니다.",
  },
  {
    date: "2026. 11. 23.",
    version: "v1.2.0",
    tag: "공유",
    summary:
      "곡 상세 모달에 YouTube(@chunithm_humen) 채널 내부 검색 및 SDVX.in 채보 확인, 모바일 하단 네비게이션 바를 도입했습니다.",
  },
  {
    date: "2026. 11. 20.",
    version: "v1.1.0",
    tag: "DB",
    summary:
      "ChuniMaru API 자동 동기화, 나무위키 한국어 별칭/작곡가 음차 검색, 개인정보처리방침 동의 및 통계/레벨 분포 페이지를 오픈했습니다.",
  },
];
