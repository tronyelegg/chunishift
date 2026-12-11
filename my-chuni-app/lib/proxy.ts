/**
 * 외부 이미지(CHUNITHM-NET 등) CORS 차단 우회를 위한 프록시 헬퍼 함수
 */
export function getProxyUrl(url: string | null | undefined): string {
  if (!url) return "";
  if (url.startsWith("http")) {
    return `https://wsrv.nl/?url=${encodeURIComponent(url)}&cors=1`;
  }
  return url;
}

/**
 * 악곡 자켓 이미지 URL 반환 (1차: CHUNITHM-NET, 2차: ChuniMaru webp 폴백)
 */
export function getJacketUrl(
  songId: string | null | undefined,
  stage: number = 0
): string | null {
  if (!songId) return null;
  if (stage === 0) {
    return getProxyUrl(`https://chunithm-net-eng.com/mobile/img/${songId}.jpg`);
  }
  if (stage === 1) {
    return getProxyUrl(`https://chunimaru.fuwamofu.net/imgs/jackets/${songId}.webp`);
  }
  return null;
}

