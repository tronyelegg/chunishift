import type { ChartScore, DiffKey, PlayerData, SongItem } from "./types";
import {
  calculateAverageRating,
  calculateTrackRating,
  diffKeyToDifficulty,
  getSongListSnapshot,
} from "./rating";

const PRIORITY_NEW_TITLES = [
  "Glitch Street",
  "On And On!!",
  "E.V.E",
  "ウニの歌(Nanoru Naganai Remix)",
];

function getBestChartInfo(
  song: SongItem
): { diff: DiffKey; constant: number } | null {
  if (!song.charts) return null;
  if (song.charts.ULT && (song.charts.ULT.const || song.charts.ULT.level) >= 14.0) {
    return {
      diff: "ULT",
      constant: song.charts.ULT.const || song.charts.ULT.level,
    };
  }
  if (song.charts.MAS && (song.charts.MAS.const || song.charts.MAS.level) > 0) {
    return {
      diff: "MAS",
      constant: song.charts.MAS.const || song.charts.MAS.level,
    };
  }
  if (song.charts.EXP && (song.charts.EXP.const || song.charts.EXP.level) > 0) {
    return {
      diff: "EXP",
      constant: song.charts.EXP.const || song.charts.EXP.level,
    };
  }
  return null;
}

// 결정론적 샘플 점수 생성기 (일부 곡은 1,007,200 / 1,008,750 등으로 설정해 목표 추천이 풍부히 나오게 구성)
const BEST_SCORE_PRESETS = [
  1009350, 1009120, 1008650, 1007980, 1007320, 1008910, 1009040, 1007680,
  1006850, 1008410, 1009210, 1007450, 1008120, 1006420, 1008820, 1007890,
  1009010, 1006950, 1008340, 1007560, 1006210, 1008740, 1007410, 1008090,
  1005890, 1007720, 1006680, 1007920, 1004850, 1007180,
];

const NEW_SCORE_PRESETS = [
  1008950, 1007420, 1006850, 1008320, 1009140, 1007840, 1006350, 1008620,
  1007290, 1008050, 1005940, 1007650, 1008490, 1006720, 1007390, 1005180,
  1007910, 1004620, 1006490, 1005780,
];

function buildSamplePlayerData(): PlayerData {
  const allSongs = getSongListSnapshot();

  const newCandidates: { song: SongItem; diff: DiffKey; constant: number }[] = [];
  const bestCandidates: { song: SongItem; diff: DiffKey; constant: number }[] = [];
  const extraCandidates: { song: SongItem; diff: DiffKey; constant: number }[] = [];

  for (const song of allSongs) {
    const info = getBestChartInfo(song);
    if (!info) continue;

    if (song.isNew) {
      if (info.constant >= 13.0) {
        newCandidates.push({ song, ...info });
      }
    } else if (info.constant >= 14.5 && info.constant <= 15.7) {
      bestCandidates.push({ song, ...info });
    } else if (info.constant >= 13.5 && info.constant < 14.5) {
      extraCandidates.push({ song, ...info });
    }
  }

  // NEW 20 구성: 지정 신곡 우선 + 상수 상위 곡
  newCandidates.sort((a, b) => {
    const pA = PRIORITY_NEW_TITLES.includes(a.song.title) ? 1 : 0;
    const pB = PRIORITY_NEW_TITLES.includes(b.song.title) ? 1 : 0;
    if (pB !== pA) return pB - pA;
    return b.constant - a.constant;
  });

  const selectedNew = newCandidates.slice(0, 20).map((item, idx) => {
    const score = NEW_SCORE_PRESETS[idx % NEW_SCORE_PRESETS.length];
    return {
      title: item.song.title,
      difficulty: diffKeyToDifficulty[item.diff],
      score,
      isAllJustice: score >= 1008800,
      isFullCombo: score >= 1007300,
      fullChainLv: 0,
      idx: item.song.idx,
      trackRating: calculateTrackRating(item.constant, score),
    };
  });

  // BEST 30 구성: 14.5 ~ 15.7 고상수 곡 중심
  bestCandidates.sort((a, b) => b.constant - a.constant);
  // 너무 극단적인 15.7만 모이지 않도록 고르게 30곡 추출
  const step = Math.max(1, Math.floor(bestCandidates.length / 40));
  const spreadBest: typeof bestCandidates = [];
  for (let i = 0; i < bestCandidates.length && spreadBest.length < 30; i += step) {
    spreadBest.push(bestCandidates[i]);
  }
  const bestScored = spreadBest.map((item, idx) => {
    const score = BEST_SCORE_PRESETS[idx % BEST_SCORE_PRESETS.length];
    return {
      title: item.song.title,
      difficulty: diffKeyToDifficulty[item.diff],
      score,
      isAllJustice: score >= 1008600,
      isFullCombo: score >= 1007200,
      fullChainLv: idx % 7 === 0 ? 1 : 0,
      idx: item.song.idx,
      trackRating: calculateTrackRating(item.constant, score),
    };
  });

  bestScored.sort((a, b) => b.trackRating - a.trackRating);
  selectedNew.sort((a, b) => b.trackRating - a.trackRating);

  const stripMeta = (
    list: Array<ChartScore & { trackRating: number }>
  ): ChartScore[] =>
    list.map(({ trackRating: _rt, ...rest }) => rest);

  const best = stripMeta(bestScored);
  const newList = stripMeta(selectedNew);

  // 추가 플레이 기록 40곡 (전체 기록 탭 및 목표 분석 후보용)
  const extraCharts: ChartScore[] = [];
  const remainingBest = bestCandidates
    .filter((b) => !best.some((x) => x.idx === b.song.idx))
    .slice(0, 20);
  const sampleExtras = [...remainingBest, ...extraCandidates.slice(0, 20)];

  sampleExtras.forEach((item, idx) => {
    const score = 1002500 + ((idx * 317) % 6200); // 1,002,500 ~ 1,008,699
    extraCharts.push({
      title: item.song.title,
      difficulty: diffKeyToDifficulty[item.diff],
      score,
      isAllJustice: score >= 1008200,
      isFullCombo: score >= 1006800,
      fullChainLv: 0,
      idx: item.song.idx,
    });
  });

  const combinedTop = [...best, ...newList];
  const computedRating = calculateAverageRating(combinedTop);

  return {
    appVersion: "sample-preview",
    name: "SHIFT★DEMO",
    level: 78,
    rating: computedRating > 0 ? computedRating : 16.48,
    playCount: "412",
    currentPlayCount: "68",
    lastPlayed: "2026-12-06T18:30:00+09:00",
    updatedAt: "2026-12-06T18:30:00+09:00",
    characterImage: null,
    honor: "CHUNITHM MATE",
    subHonor: "SAMPLE PREVIEW",
    publicHandle: "demo",
    isProfilePublic: true,
    best,
    new: newList,
    score: [...best, ...newList, ...extraCharts],
  };
}

export const SAMPLE_PLAYER_DATA: PlayerData = buildSamplePlayerData();
