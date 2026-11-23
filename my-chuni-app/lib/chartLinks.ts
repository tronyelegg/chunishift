/**
 * sdvx.in 및 チュウニズム譜面保管所 (YouTube) 채보 연동 유틸리티
 */

export const SDVX_BASE_URL = "https://sdvx.in/chunithm.php";
export const YOUTUBE_HUMEN_CHANNEL = "https://www.youtube.com/@chunithm_humen";

/**
 * sdvx.in CHUNITHM 채보 페이지 링크
 */
export function getSdvxChartUrl(_title?: string): string {
  return SDVX_BASE_URL;
}

/**
 * YouTube @chunithm_humen 채널 내부 검색 링크
 *
 * 채널 페이지 내 검색 탭(/@chunithm_humen/search?query=...)을 활용하여
 * @chunithm_humen 채널의 영상만 정확하게 검색합니다.
 * 난이도(Master 등)를 붙이지 않고 오직 순수 곡명만으로 검색하여
 * 채널 내 모든 관련 채보 영상(MASTER, EXPERT 등)이 정확하게 검색되도록 합니다.
 */
export function getYoutubeHumenVideoUrl(title: string, _diff?: string): string {
  const cleanTitle = title.replace(/[［］【】「」]/g, " ").trim();
  return `https://www.youtube.com/@chunithm_humen/search?query=${encodeURIComponent(cleanTitle)}`;
}

/**
 * YouTube @chunithm_humen 채널 내부 검색 링크 (동일하게 곡명 검색)
 */
export function getYoutubeChannelSearchUrl(title: string): string {
  return getYoutubeHumenVideoUrl(title);
}
