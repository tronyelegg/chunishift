import type { ChartScore, DiffKey, Difficulty, PlayerData, SongItem } from "./types";
import rawSongDB from "../data/chunimaru_db.json";

export const difficultyMap: Record<Difficulty | string, DiffKey> = {
  Basic: "BAS",
  Advanced: "ADV",
  Expert: "EXP",
  Master: "MAS",
  Ultima: "ULT",
};

export const diffKeyToDifficulty: Record<DiffKey, Difficulty> = {
  BAS: "Basic",
  ADV: "Advanced",
  EXP: "Expert",
  MAS: "Master",
  ULT: "Ultima",
};

const ALL_DIFF_KEYS: DiffKey[] = ["BAS", "ADV", "EXP", "MAS", "ULT"];

export function normalizeSongTitle(title: string): string {
  return title.trim().replace(/\s+/g, " ").toLowerCase();
}

export function toDiffKey(diff: DiffKey | Difficulty | string | undefined | null): DiffKey | null {
  if (!diff) return null;
  const upper = String(diff).trim().toUpperCase();
  if (upper === "BAS" || upper === "BASIC") return "BAS";
  if (upper === "ADV" || upper === "ADVANCED") return "ADV";
  if (upper === "EXP" || upper === "EXPERT") return "EXP";
  if (upper === "MAS" || upper === "MASTER") return "MAS";
  if (upper === "ULT" || upper === "ULTIMA") return "ULT";
  return null;
}

// Live Observable Song DB Store
let songList: SongItem[] = [];
let songByIdxMap = new Map<number, SongItem>();
let songByTitleMap = new Map<string, SongItem>();
let songByNormTitleMap = new Map<string, SongItem>();
let songDBVersion = 0;
let songDBMeta: { gameVersion: string; generatedAt?: string; songCount: number } = {
  gameVersion: "Mate",
  generatedAt: undefined,
  songCount: 0,
};

const listeners = new Set<() => void>();

function rebuildSongMaps(
  songs: SongItem[],
  gameVersion?: string,
  generatedAt?: string
) {
  const nextByIdx = new Map<number, SongItem>();
  const nextByTitle = new Map<string, SongItem>();
  const nextByNorm = new Map<string, SongItem>();

  for (const song of songs) {
    if (song.idx != null) nextByIdx.set(song.idx, song);
    if (song.title) {
      nextByTitle.set(song.title, song);
      const norm = normalizeSongTitle(song.title);
      if (!nextByNorm.has(norm)) {
        nextByNorm.set(norm, song);
      }
    }
  }

  songList = songs;
  songByIdxMap = nextByIdx;
  songByTitleMap = nextByTitle;
  songByNormTitleMap = nextByNorm;
  songDBMeta = {
    gameVersion: gameVersion || songDBMeta.gameVersion || "Mate",
    generatedAt: generatedAt || songDBMeta.generatedAt,
    songCount: songs.length,
  };
  songDBVersion += 1;
}

// 초기 번들 DB로 즉시 초기화
{
  const initialSongs: SongItem[] = Array.isArray(rawSongDB)
    ? (rawSongDB as SongItem[])
    : ((rawSongDB as { songs?: SongItem[] }).songs || []);
  const dbMeta = rawSongDB as { gameVersion?: string; generatedAt?: string };
  rebuildSongMaps(initialSongs, dbMeta.gameVersion, dbMeta.generatedAt);
}

/**
 * 런타임에서 최신 ChuniMaru DB로 스토어 수화(Hydrate)
 */
export function hydrateLiveSongDB(data: {
  songs?: SongItem[];
  gameVersion?: string;
  generatedAt?: string;
}): boolean {
  if (!data || !Array.isArray(data.songs) || data.songs.length === 0) {
    return false;
  }

  const incomingCount = data.songs.length;
  const incomingGen = data.generatedAt || "";
  const currentGen = songDBMeta.generatedAt || "";

  const isNewer =
    incomingCount !== songList.length ||
    (incomingGen && incomingGen > currentGen);

  if (!isNewer) return false;

  rebuildSongMaps(data.songs, data.gameVersion, data.generatedAt);
  listeners.forEach((fn) => fn());
  return true;
}

export function subscribeSongDB(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getSongListSnapshot(): SongItem[] {
  return songList;
}

export function getSongDBVersionSnapshot(): number {
  return songDBVersion;
}

export function getSongDBMetaSnapshot(): {
  gameVersion: string;
  generatedAt?: string;
  songCount: number;
} {
  return songDBMeta;
}

/**
 * 곡 메타데이터 조회 (idx 우선 -> 원제 일치 -> 정규화 제목 일치)
 */
export function findSongMeta(song: { idx?: number; title: string }): SongItem | undefined {
  if (song.idx != null && songByIdxMap.has(song.idx)) {
    return songByIdxMap.get(song.idx);
  }
  if (song.title && songByTitleMap.has(song.title)) {
    return songByTitleMap.get(song.title);
  }
  if (song.title) {
    return songByNormTitleMap.get(normalizeSongTitle(song.title));
  }
  return undefined;
}

/**
 * 곡 보면 상수(Internal Constant) 또는 표기 레벨 조회
 */
export function getConstant(songData: { idx?: number; title: string; difficulty: Difficulty | string }): number | null {
  const song = findSongMeta(songData);
  if (!song || !song.charts) return null;

  const diffKey = toDiffKey(songData.difficulty) || difficultyMap[songData.difficulty];
  if (!diffKey) return null;

  const diffData = song.charts[diffKey];
  if (diffData) {
    if (diffData.const > 0) return diffData.const;
    if (diffData.level > 0) return diffData.level;
  }
  return null;
}

// ==========================================
// 유저 전체 플레이 기록 인덱싱 (playerData.score + best + new)
// ==========================================

export interface UserScoreIndex {
  byIdxDiff: Map<string, ChartScore>;
  byTitleDiff: Map<string, ChartScore>;
  byNormTitleDiff: Map<string, ChartScore>;
  allPlayed: ChartScore[];
  hasFullScoreData: boolean;
}

function mergeChartScore(existing: ChartScore | undefined, incoming: ChartScore): ChartScore {
  if (!existing) return incoming;
  return {
    title: existing.title || incoming.title,
    difficulty: existing.difficulty || incoming.difficulty,
    score: Math.max(existing.score, incoming.score),
    isAllJustice: Boolean(existing.isAllJustice || incoming.isAllJustice),
    isFullCombo: Boolean(existing.isFullCombo || incoming.isFullCombo),
    fullChainLv: Math.max(existing.fullChainLv || 0, incoming.fullChainLv || 0),
    idx: existing.idx ?? incoming.idx,
  };
}

export function buildUserScoreIndex(playerData: PlayerData | null | undefined): UserScoreIndex {
  const byIdxDiff = new Map<string, ChartScore>();
  const byTitleDiff = new Map<string, ChartScore>();
  const byNormTitleDiff = new Map<string, ChartScore>();

  if (!playerData) {
    return {
      byIdxDiff,
      byTitleDiff,
      byNormTitleDiff,
      allPlayed: [],
      hasFullScoreData: false,
    };
  }

  const hasFullScoreData = Array.isArray(playerData.score) && playerData.score.length > 0;
  const rawSources = [
    ...(playerData.score || []),
    ...(playerData.best || []),
    ...(playerData.new || []),
  ];

  // 중복 제거 및 최고 기록 병합 (반드시 score > 0 인 실제 플레이 곡만 반영)
  const uniqueMap = new Map<string, ChartScore>();

  for (const entry of rawSources) {
    if (!entry || typeof entry.score !== "number" || entry.score <= 0) continue;
    const diffKey = toDiffKey(entry.difficulty);
    if (!diffKey) continue;

    const normTitle = normalizeSongTitle(entry.title || "");
    const uniqueKey = entry.idx != null ? `idx:${entry.idx}:${diffKey}` : `title:${normTitle}:${diffKey}`;
    const merged = mergeChartScore(uniqueMap.get(uniqueKey), entry);
    uniqueMap.set(uniqueKey, merged);
  }

  const allPlayed = Array.from(uniqueMap.values());

  for (const item of allPlayed) {
    const diffKey = toDiffKey(item.difficulty);
    if (!diffKey) continue;

    if (item.idx != null) {
      const k = `${item.idx}_${diffKey}`;
      byIdxDiff.set(k, mergeChartScore(byIdxDiff.get(k), item));
    }
    if (item.title) {
      const kTitle = `${item.title}_${diffKey}`;
      byTitleDiff.set(kTitle, mergeChartScore(byTitleDiff.get(kTitle), item));

      const kNorm = `${normalizeSongTitle(item.title)}_${diffKey}`;
      byNormTitleDiff.set(kNorm, mergeChartScore(byNormTitleDiff.get(kNorm), item));
    }
  }

  return {
    byIdxDiff,
    byTitleDiff,
    byNormTitleDiff,
    allPlayed,
    hasFullScoreData,
  };
}

export function getUserScoreForChart(
  index: UserScoreIndex,
  song: { idx?: number; title: string },
  diff: DiffKey | Difficulty | string
): ChartScore | undefined {
  const diffKey = toDiffKey(diff);
  if (!diffKey) return undefined;

  if (song.idx != null) {
    const foundByIdx = index.byIdxDiff.get(`${song.idx}_${diffKey}`);
    if (foundByIdx) return foundByIdx;
  }
  if (song.title) {
    const foundByTitle = index.byTitleDiff.get(`${song.title}_${diffKey}`);
    if (foundByTitle) return foundByTitle;

    const foundByNorm = index.byNormTitleDiff.get(`${normalizeSongTitle(song.title)}_${diffKey}`);
    if (foundByNorm) return foundByNorm;
  }
  return undefined;
}

export function getUserScoresForSong(
  index: UserScoreIndex,
  song: { idx?: number; title: string }
): Partial<Record<DiffKey, ChartScore>> {
  const result: Partial<Record<DiffKey, ChartScore>> = {};
  for (const diff of ALL_DIFF_KEYS) {
    const found = getUserScoreForChart(index, song, diff);
    if (found && found.score > 0) {
      result[diff] = found;
    }
  }
  return result;
}

/**
 * CHUNITHM 레이팅 공식에 따른 단일 곡 레이팅(Track Rating) 계산
 */
export function calculateTrackRating(constant: number, score: number): number {
  const base = Math.round(constant * 100);
  let bonus = 0;

  if (score >= 1009000) bonus = 215;
  else if (score >= 1007500) bonus = 200 + Math.floor((score - 1007500) / 100);
  else if (score >= 1005000) bonus = 150 + Math.floor((score - 1005000) / 50);
  else if (score >= 1000000) bonus = 100 + Math.floor((score - 1000000) / 100);
  else if (score >= 990000) bonus = 60 + Math.floor((score - 990000) / 250);
  else if (score >= 975000) bonus = 0 + Math.floor((score - 975000) / 250);
  else if (score >= 950000) bonus = -167 + Math.floor((score - 950000) / 150);
  else if (score >= 925000) bonus = -334 + Math.floor((score - 925000) / 150);
  else if (score >= 900000) bonus = -500 + Math.floor((score - 900000) / 150);

  return Math.max(0, base + bonus) / 100;
}

/**
 * 스코어에 따른 랭크(Rank) 문자열 및 스타일 반환
 */
export function getScoreRank(score: number): { rank: string; colorClass: string; badgeBg: string } {
  if (score >= 1009000) {
    return {
      rank: "SSS+",
      colorClass: "text-amber-300 font-black",
      badgeBg: "bg-linear-to-r from-amber-400 via-pink-400 to-indigo-400 text-black font-black",
    };
  }
  if (score >= 1007500) {
    return {
      rank: "SSS",
      colorClass: "text-amber-400 font-extrabold",
      badgeBg: "bg-amber-400 text-zinc-950 font-black shadow-amber-500/30",
    };
  }
  if (score >= 1005000) {
    return {
      rank: "SS+",
      colorClass: "text-yellow-300 font-extrabold",
      badgeBg: "bg-linear-to-r from-yellow-300 to-amber-500 text-zinc-950 font-black",
    };
  }
  if (score >= 1000000) {
    return {
      rank: "SS",
      colorClass: "text-yellow-400 font-extrabold",
      badgeBg: "bg-yellow-400 text-zinc-950 font-black",
    };
  }
  if (score >= 990000) {
    return {
      rank: "S+",
      colorClass: "text-emerald-400 font-bold",
      badgeBg: "bg-emerald-500 text-white font-bold",
    };
  }
  if (score >= 975000) {
    return {
      rank: "S",
      colorClass: "text-emerald-500 font-bold",
      badgeBg: "bg-emerald-600 text-white font-bold",
    };
  }
  if (score >= 950000) {
    return {
      rank: "AAA",
      colorClass: "text-sky-400 font-bold",
      badgeBg: "bg-sky-600 text-white font-bold",
    };
  }
  if (score >= 925000) {
    return {
      rank: "AA",
      colorClass: "text-sky-500 font-medium",
      badgeBg: "bg-sky-700 text-white font-medium",
    };
  }
  if (score >= 900000) {
    return {
      rank: "A",
      colorClass: "text-blue-400 font-medium",
      badgeBg: "bg-blue-700 text-white font-medium",
    };
  }
  if (score >= 800000) {
    return {
      rank: "BBB",
      colorClass: "text-zinc-400",
      badgeBg: "bg-zinc-700 text-zinc-200",
    };
  }
  return {
    rank: "C",
    colorClass: "text-zinc-500",
    badgeBg: "bg-zinc-800 text-zinc-400",
  };
}

/**
 * 레이팅 수치에 따른 등급(티어) 스타일 반환 (Rainbow, Platinum, Gold 등)
 */
export function getRatingTier(rating: number): { tierName: string; textClass: string; badgeClass: string } {
  if (rating >= 16.0) {
    return {
      tierName: "Rainbow",
      textClass: "bg-linear-to-r from-red-400 via-yellow-300 via-emerald-400 via-sky-400 to-purple-400 bg-clip-text text-transparent drop-shadow-md",
      badgeClass: "bg-linear-to-r from-red-500 via-yellow-400 via-emerald-400 to-purple-500 text-zinc-950 shadow-lg shadow-purple-500/20",
    };
  }
  if (rating >= 15.25) {
    return {
      tierName: "Platinum",
      textClass: "text-slate-100 drop-shadow-[0_0_8px_rgba(255,255,255,0.7)]",
      badgeClass: "bg-linear-to-r from-slate-200 via-white to-slate-300 text-zinc-950 shadow-md shadow-white/20",
    };
  }
  if (rating >= 14.5) {
    return {
      tierName: "Gold",
      textClass: "text-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.5)]",
      badgeClass: "bg-linear-to-r from-amber-400 via-yellow-300 to-amber-500 text-zinc-950 shadow-md shadow-amber-500/30",
    };
  }
  if (rating >= 13.25) {
    return {
      tierName: "Silver",
      textClass: "text-zinc-300",
      badgeClass: "bg-zinc-300 text-zinc-900",
    };
  }
  if (rating >= 12.0) {
    return {
      tierName: "Bronze",
      textClass: "text-amber-700 dark:text-amber-600",
      badgeClass: "bg-amber-700 text-white",
    };
  }
  return {
    tierName: "Standard",
    textClass: "text-purple-400",
    badgeClass: "bg-purple-600 text-white",
  };
}

/**
 * 전체 곡들의 평균 레이팅 계산
 */
export function calculateAverageRating(songs: ChartScore[]): number {
  if (!songs || songs.length === 0) return 0;
  let total = 0;
  let count = 0;

  for (const song of songs) {
    const constant = getConstant(song);
    if (constant != null) {
      total += calculateTrackRating(constant, song.score);
      count++;
    }
  }

  return count > 0 ? Math.floor((total / count) * 100) / 100 : 0;
}
