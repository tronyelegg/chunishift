import type { ChartScore, PlayerData, SongItem } from "./types";
import {
  calculateTrackRating,
  findSongMeta,
  getConstant,
  normalizeSongTitle,
  toDiffKey,
  type UserScoreIndex,
} from "./rating";

export interface RatingRecommendation {
  song: ChartScore;
  meta: SongItem | undefined;
  isNewSlot: boolean;
  isInCurrentTop: boolean;
  currentScore: number;
  targetScore: number;
  targetRank: string;
  scoreDelta: number;
  currentTrackRating: number;
  targetTrackRating: number;
  trackRatingGain: number;
  reachesNextStep: boolean;
}

export interface RatingAdvisorResult {
  currentAvg: number;
  nextStepRating: number;
  neededTrackRatingSum: number;
  bestFloor: number;
  newFloor: number;
  recommendations: RatingRecommendation[];
}

const TARGET_MILESTONES: { score: number; rank: string }[] = [
  { score: 1000000, rank: "SS" },
  { score: 1005000, rank: "SS+" },
  { score: 1007500, rank: "SSS" },
  { score: 1009000, rank: "SSS+" },
];

function makeChartKey(song: { idx?: number; title: string; difficulty: string }): string {
  const diffKey = toDiffKey(song.difficulty) || song.difficulty;
  return song.idx != null
    ? `idx:${song.idx}:${diffKey}`
    : `title:${normalizeSongTitle(song.title)}:${diffKey}`;
}

export function analyzeRatingTargets(
  playerData: PlayerData | null | undefined,
  scoreIndex: UserScoreIndex
): RatingAdvisorResult | null {
  if (!playerData) return null;

  const bestList = (playerData.best || []).slice(0, 30);
  const newList = (playerData.new || []).slice(0, 20);
  if (bestList.length === 0 && newList.length === 0) return null;

  const bestRatings = bestList.map((s) => {
    const c = getConstant(s);
    return c ? calculateTrackRating(c, s.score) : 0;
  });
  const newRatings = newList.map((s) => {
    const c = getConstant(s);
    return c ? calculateTrackRating(c, s.score) : 0;
  });

  const exactSum =
    bestRatings.reduce((acc, r) => acc + r, 0) +
    newRatings.reduce((acc, r) => acc + r, 0);

  const denom = 50;
  const currentAvg = Math.floor((exactSum / denom) * 100) / 100;
  const nextStepRating = Number((currentAvg + 0.01).toFixed(2));
  const neededTrackRatingSum = Math.max(
    0.01,
    Number((nextStepRating * denom - exactSum).toFixed(2))
  );

  const validBestRatings = bestRatings.filter((r) => r > 0);
  const validNewRatings = newRatings.filter((r) => r > 0);
  const bestFloor =
    bestList.length >= 30 && validBestRatings.length > 0
      ? Math.min(...validBestRatings)
      : 0;
  const newFloor =
    newList.length >= 20 && validNewRatings.length > 0
      ? Math.min(...validNewRatings)
      : 0;

  const bestKeys = new Set(bestList.map(makeChartKey));
  const newKeys = new Set(newList.map(makeChartKey));

  const candidates: Array<RatingRecommendation & { efficiency: number }> = [];

  const evaluateChart = (
    song: ChartScore,
    isInCurrentTop: boolean,
    isNewSlot: boolean,
    baselineFloor: number
  ) => {
    if (song.score >= 1009000) return;
    const constant = getConstant(song);
    if (!constant || constant <= 0) return;

    const meta = findSongMeta(song);
    const currentTrackRating = calculateTrackRating(constant, song.score);

    // 현재 점수가 목표 임계점보다 낮으면 가장 먼저 유의미한(+0.05 이상) 상승을 주는 마일스톤 탐색
    for (const milestone of TARGET_MILESTONES) {
      if (milestone.score <= song.score) continue;

      const targetTrackRating = calculateTrackRating(constant, milestone.score);
      const effectiveBaseline = isInCurrentTop
        ? currentTrackRating
        : Math.max(currentTrackRating, baselineFloor);
      const gain = Number((targetTrackRating - effectiveBaseline).toFixed(2));

      if (gain >= 0.05) {
        const scoreDelta = milestone.score - song.score;
        const efficiency = gain / Math.max(300, scoreDelta);
        candidates.push({
          song,
          meta,
          isNewSlot,
          isInCurrentTop,
          currentScore: song.score,
          targetScore: milestone.score,
          targetRank: milestone.rank,
          scoreDelta,
          currentTrackRating,
          targetTrackRating,
          trackRatingGain: gain,
          reachesNextStep: gain >= neededTrackRatingSum,
          efficiency,
        });
        break; // 곡당 가장 현실적인 다음 목표 1개만 제안
      }
    }
  };

  // a) 현재 BEST 30 / NEW 20 내 곡 개선 추천
  for (const s of bestList) {
    evaluateChart(s, true, false, 0);
  }
  for (const s of newList) {
    evaluateChart(s, true, true, 0);
  }

  // b) 전체 기록 중 BEST 30 / NEW 20 밖에 있지만 랭크업 시 진입 가능한 곡
  for (const s of scoreIndex.allPlayed) {
    if (s.score < 990000 || s.score >= 1009000) continue;
    const key = makeChartKey(s);
    if (bestKeys.has(key) || newKeys.has(key)) continue;

    const meta = findSongMeta(s);
    const isNewSong = Boolean(meta?.isNew);
    const floor = isNewSong ? newFloor : bestFloor;
    evaluateChart(s, false, isNewSong, floor);
  }

  candidates.sort((a, b) => {
    if (b.efficiency !== a.efficiency) return b.efficiency - a.efficiency;
    return b.trackRatingGain - a.trackRatingGain;
  });

  // 중복 곡 제거 및 상위 8개 반환
  const seen = new Set<string>();
  const recommendations: RatingRecommendation[] = [];
  for (const item of candidates) {
    const key = makeChartKey(item.song);
    if (seen.has(key)) continue;
    seen.add(key);
    const { efficiency: _eff, ...rec } = item;
    recommendations.push(rec);
    if (recommendations.length >= 8) break;
  }

  return {
    currentAvg,
    nextStepRating,
    neededTrackRatingSum,
    bestFloor,
    newFloor,
    recommendations,
  };
}
