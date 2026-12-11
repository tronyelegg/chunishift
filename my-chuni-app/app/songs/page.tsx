"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import Link from "next/link";
import { useDarkMode } from "../../hooks/useDarkMode";
import { useSongDB } from "../../hooks/useSongDB";
import { usePlayerData } from "../../hooks/usePlayerData";
import { getJacketUrl } from "../../lib/proxy";
import { matchSongSearch, SONG_ALIASES } from "../../lib/koreanSearch";
import {
  calculateTrackRating,
  getScoreRank,
  getUserScoreForChart,
  getUserScoresForSong,
} from "../../lib/rating";
import type { SongItem, DiffKey, ChartScore } from "../../lib/types";
import SongDetailModal from "../../components/SongDetailModal";
import Footer from "../../components/Footer";
import BottomNav from "../../components/BottomNav";

const ALL_GENRES = [
  "ALL",
  "POPS&ANIME",
  "niconico",
  "東方Project",
  "VARIETY",
  "イロドリミドリ",
  "ゲキマイ",
  "ORIGINAL",
];

const ALL_LEVELS = [
  "ALL",
  "15+",
  "15",
  "14+",
  "14",
  "13+",
  "13",
  "12+",
  "12",
  "11+",
  "11",
  "10+",
];

type TargetDiff = "ALL" | "MAS" | "ULT" | "EXP" | "ADV" | "BAS";
type SortOption =
  | "const_desc"
  | "const_asc"
  | "title"
  | "bpm"
  | "my_rating_desc"
  | "my_score_desc";
type RecordFilter = "ALL" | "PLAYED" | "UNPLAYED" | "SSS_PLUS" | "SSS" | "AJ" | "FC";

const RECORD_FILTER_OPTIONS: { key: RecordFilter; label: string }[] = [
  { key: "ALL", label: "전체" },
  { key: "PLAYED", label: "플레이한 곡" },
  { key: "UNPLAYED", label: "미플레이" },
  { key: "SSS_PLUS", label: "SSS+" },
  { key: "SSS", label: "SSS 이상" },
  { key: "AJ", label: "AJ" },
  { key: "FC", label: "FC 이상" },
];

const diffColorMap: Record<DiffKey, { bg: string; text: string; label: string }> = {
  BAS: { bg: "bg-emerald-600 text-white", text: "text-emerald-500", label: "BASIC" },
  ADV: { bg: "bg-amber-500 text-zinc-950 font-black", text: "text-amber-500", label: "ADVANCED" },
  EXP: { bg: "bg-red-500 text-white", text: "text-red-500", label: "EXPERT" },
  MAS: { bg: "bg-purple-600 text-white", text: "text-purple-400", label: "MASTER" },
  ULT: { bg: "bg-zinc-950 text-amber-400 border border-amber-400/60 font-black", text: "text-amber-400", label: "ULTIMA" },
};

const PRIORITY_DIFFS: DiffKey[] = ["ULT", "MAS", "EXP", "ADV", "BAS"];

function SongJacket({ songId, title }: { songId?: string; title: string }) {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    setStage(0);
  }, [songId]);

  const src = getJacketUrl(songId, stage);
  return src && stage < 2 ? (
    <img
      src={src}
      alt={title}
      crossOrigin="anonymous"
      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
      onError={() => setStage((prev) => prev + 1)}
      loading="lazy"
    />
  ) : (
    <div className="w-full h-full flex items-center justify-center text-zinc-400 text-xl font-bold">
      ♪
    </div>
  );
}

export default function SongsPage() {
  const { isDarkMode, toggleDarkMode } = useDarkMode();
  const { songs } = useSongDB();
  const { playerData, scoreIndex } = usePlayerData();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedGenre, setSelectedGenre] = useState("ALL");
  const [selectedLevel, setSelectedLevel] = useState("ALL");
  const [targetDiff, setTargetDiff] = useState<TargetDiff>("MAS");
  const [recordFilter, setRecordFilter] = useState<RecordFilter>("ALL");
  const [sortOption, setSortOption] = useState<SortOption>("const_desc");
  const [pageLimit, setPageLimit] = useState(36);
  const [selectedSong, setSelectedSong] = useState<SongItem | null>(null);

  const getRelevantUserScore = useCallback(
    (song: SongItem): { score: ChartScore; diff: DiffKey; rating: number } | null => {
      if (!playerData) return null;

      if (targetDiff !== "ALL") {
        const s = getUserScoreForChart(scoreIndex, song, targetDiff);
        if (!s || s.score <= 0) return null;
        const c = song.charts?.[targetDiff]?.const || song.charts?.[targetDiff]?.level || 0;
        return {
          score: s,
          diff: targetDiff,
          rating: c > 0 ? calculateTrackRating(c, s.score) : 0,
        };
      }

      const scores = getUserScoresForSong(scoreIndex, song);
      let bestPick: { score: ChartScore; diff: DiffKey; rating: number } | null = null;
      for (const diff of PRIORITY_DIFFS) {
        const s = scores[diff];
        if (!s || s.score <= 0) continue;
        const c = song.charts?.[diff]?.const || song.charts?.[diff]?.level || 0;
        const rt = c > 0 ? calculateTrackRating(c, s.score) : 0;
        if (!bestPick || rt > bestPick.rating) {
          bestPick = { score: s, diff, rating: rt };
        }
      }
      return bestPick;
    },
    [playerData, scoreIndex, targetDiff]
  );

  // 필터 및 검색 적용
  const filteredSongs = useMemo(() => {
    return songs.filter((song) => {
      // 1. 장르 필터
      if (selectedGenre !== "ALL" && song.genre !== selectedGenre) {
        return false;
      }

      // 2. 레벨 필터
      if (selectedLevel !== "ALL" && song.charts) {
        if (targetDiff !== "ALL") {
          const chart = song.charts[targetDiff];
          if (!chart || chart.levelDisplay !== selectedLevel) return false;
        } else {
          const hasLevel = Object.values(song.charts).some(
            (c) => c && c.levelDisplay === selectedLevel
          );
          if (!hasLevel) return false;
        }
      }

      // 3. 내 기록 필터
      if (playerData && recordFilter !== "ALL") {
        const relevant = getRelevantUserScore(song);
        if (recordFilter === "PLAYED" && !relevant) return false;
        if (recordFilter === "UNPLAYED" && relevant) return false;
        if (recordFilter === "SSS_PLUS" && (!relevant || relevant.score.score < 1009000)) return false;
        if (recordFilter === "SSS" && (!relevant || relevant.score.score < 1007500)) return false;
        if (recordFilter === "AJ" && (!relevant || !relevant.score.isAllJustice)) return false;
        if (recordFilter === "FC" && (!relevant || (!relevant.score.isFullCombo && !relevant.score.isAllJustice))) return false;
      }

      // 4. 한글/영어/일어 및 음차 통합 검색
      if (searchQuery.trim() !== "") {
        if (!matchSongSearch(song, searchQuery)) {
          return false;
        }
      }

      return true;
    });
  }, [songs, selectedGenre, selectedLevel, targetDiff, recordFilter, searchQuery, playerData, getRelevantUserScore]);

  // 정렬 적용
  const sortedSongs = useMemo(() => {
    const list = [...filteredSongs];

    const getCompareConst = (song: SongItem) => {
      if (!song.charts) return 0;
      if (targetDiff !== "ALL" && song.charts[targetDiff]) {
        return song.charts[targetDiff]?.const || 0;
      }
      return song.charts.MAS?.const || song.charts.EXP?.const || 0;
    };

    return list.sort((a, b) => {
      if (sortOption === "my_rating_desc") {
        const rtA = getRelevantUserScore(a)?.rating || -1;
        const rtB = getRelevantUserScore(b)?.rating || -1;
        if (rtB !== rtA) return rtB - rtA;
        return getCompareConst(b) - getCompareConst(a);
      }
      if (sortOption === "my_score_desc") {
        const scA = getRelevantUserScore(a)?.score.score || -1;
        const scB = getRelevantUserScore(b)?.score.score || -1;
        if (scB !== scA) return scB - scA;
        return getCompareConst(b) - getCompareConst(a);
      }
      if (sortOption === "const_desc") {
        return getCompareConst(b) - getCompareConst(a);
      }
      if (sortOption === "const_asc") {
        return getCompareConst(a) - getCompareConst(b);
      }
      if (sortOption === "title") {
        return a.title.localeCompare(b.title);
      }
      if (sortOption === "bpm") {
        return (b.bpm || 0) - (a.bpm || 0);
      }
      return 0;
    });
  }, [filteredSongs, sortOption, targetDiff, getRelevantUserScore]);

  // 페이지네이션 슬라이스
  const visibleSongs = useMemo(() => {
    return sortedSongs.slice(0, pageLimit);
  }, [sortedSongs, pageLimit]);

  // 검색 조건 변경 시 페이지 리셋
  useEffect(() => {
    setPageLimit(36);
  }, [searchQuery, selectedGenre, selectedLevel, targetDiff, recordFilter, sortOption]);

  return (
    <div className="min-h-screen text-zinc-900 dark:text-zinc-100 font-sans transition-colors duration-300 flex flex-col pb-20 sm:pb-0">
      {/* 상단 Sticky 헤더 */}
      <header className="sticky top-0 z-40 backdrop-blur-md bg-white/75 dark:bg-zinc-950/75 border-b border-zinc-200/80 dark:border-zinc-800/80 transition-colors">
        <div className="max-w-7xl mx-auto px-4 h-16 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="text-lg font-black tracking-tighter bg-linear-to-r from-sky-500 via-indigo-500 to-purple-500 bg-clip-text text-transparent"
            >
              CHUNITHM SHIFT
            </Link>
            <span className="text-xs px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950/80 text-sky-600 dark:text-sky-400 font-black border border-sky-200 dark:border-sky-800/60">
              상수표
            </span>
          </div>

          <div className="flex gap-2 sm:gap-3 items-center">
            <Link
              href="/"
              className="px-3 py-1.5 text-xs sm:text-sm font-bold text-zinc-700 dark:text-zinc-200 hover:text-sky-500 transition hidden md:inline-flex"
            >
              대시보드
            </Link>
            <Link
              href="/stats"
              className="px-3 py-1.5 text-xs sm:text-sm font-bold text-zinc-700 dark:text-zinc-200 hover:text-sky-500 transition hidden md:inline-flex"
            >
              통계
            </Link>
            <Link
              href="/level-distribution"
              className="px-3 py-1.5 text-xs sm:text-sm font-bold text-zinc-700 dark:text-zinc-200 hover:text-sky-500 transition hidden md:inline-flex"
            >
              레벨별 분포
            </Link>
            <Link
              href="/export"
              className="px-3 py-1.5 text-xs sm:text-sm font-bold text-zinc-700 dark:text-zinc-200 hover:text-sky-500 transition hidden md:inline-flex"
            >
              사진관
            </Link>

            <button
              onClick={toggleDarkMode}
              className="p-2 text-sm rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 transition cursor-pointer"
              aria-label="테마 전환"
            >
              {isDarkMode ? "☀️" : "🌙"}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto w-full px-4 py-6 sm:py-8">
        {/* 상단 타이틀 & 검색창 */}
        <div className="mb-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              CHUNITHM 보면 상수표
            </h1>
            {playerData && (
              <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60">
                ✓ {playerData.name}님의 기록 {scoreIndex.allPlayed.length.toLocaleString()}건 연동됨
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mb-4">
            CHUNITHM 전체 {songs.length.toLocaleString()}곡의 난이도별 세부 보면 상수와 내 플레이 기록을 함께 검색하세요.
            <br className="hidden sm:inline" />
            나무위키 한국어 번역명 및 음차(예: <strong>포세이큰 테일, 말쿠트, 엔드마크, 천본앵</strong>)나 작곡가 한국명(예: <strong>토파조, 리프, 사쿠죠</strong>)으로도 편리하게 검색할 수 있습니다.
          </p>

          {/* 대형 검색창 */}
          <div className="relative w-full max-w-2xl">
            <div className="absolute inset-y-0 left-3.5 flex items-center pointer-events-none text-zinc-400">
              🔍
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="곡명, 작곡가, 한글 번역명, 음차(예: 말쿠트, 포세이큰 테일, 토파조) 검색..."
              className="w-full pl-10 pr-10 py-3 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 focus:border-sky-500 dark:focus:border-sky-500 outline-none text-sm font-bold shadow-xs transition"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute inset-y-0 right-3.5 flex items-center text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 text-sm cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* 필터 컨트롤 패널 (maishift 스타일) */}
        <div className="bg-white/80 dark:bg-zinc-900/80 backdrop-blur-sm p-4 rounded-2xl border border-zinc-200/90 dark:border-zinc-800/90 shadow-sm mb-6 flex flex-col gap-4">
          {/* 1. 난이도 기준 선택 */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-zinc-400 w-16 shrink-0">난이도</span>
            <div className="flex items-center gap-1.5 flex-wrap">
              {(["MAS", "ULT", "EXP", "ADV", "BAS", "ALL"] as TargetDiff[]).map((diff) => (
                <button
                  key={diff}
                  onClick={() => setTargetDiff(diff)}
                  className={`px-3 py-1 text-xs font-black rounded-lg transition-all cursor-pointer ${
                    targetDiff === diff
                      ? diff === "MAS"
                        ? "bg-purple-600 text-white shadow-xs"
                        : diff === "ULT"
                        ? "bg-zinc-950 text-amber-400 border border-amber-400 shadow-xs"
                        : diff === "EXP"
                        ? "bg-red-500 text-white shadow-xs"
                        : "bg-sky-500 text-white shadow-xs"
                      : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                  }`}
                >
                  {diff === "ALL" ? "전체 난이도" : diff}
                </button>
              ))}
            </div>
          </div>

          {/* 2. 레벨 필터 */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-zinc-400 w-16 shrink-0">레벨</span>
            <div className="flex items-center gap-1 flex-wrap">
              {ALL_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  onClick={() => setSelectedLevel(lvl)}
                  className={`px-2.5 py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                    selectedLevel === lvl
                      ? "bg-sky-600 text-white shadow-xs"
                      : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          {/* 3. 장르 필터 */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-zinc-400 w-16 shrink-0">장르</span>
            <div className="flex items-center gap-1 flex-wrap">
              {ALL_GENRES.map((genre) => (
                <button
                  key={genre}
                  onClick={() => setSelectedGenre(genre)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
                    selectedGenre === genre
                      ? "bg-indigo-600 text-white shadow-xs font-black"
                      : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                  }`}
                >
                  {genre === "ALL" ? "전체 장르" : genre}
                </button>
              ))}
            </div>
          </div>

          {/* 4. 내 기록 필터 */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-zinc-400 w-16 shrink-0">내 기록</span>
            {playerData ? (
              <div className="flex items-center gap-1.5 flex-wrap">
                {RECORD_FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    onClick={() => setRecordFilter(opt.key)}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                      recordFilter === opt.key
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            ) : (
              <span className="text-xs text-zinc-400">
                <Link href="/" className="text-sky-500 font-bold hover:underline">
                  대시보드에서 Google 로그인 및 북마크릿 동기화
                </Link>
                를 진행하면 곡별 내 기록이 표시됩니다.
              </span>
            )}
          </div>

          {/* 하단 바: 정렬 옵션 & 검색 결과 수 */}
          <div className="flex justify-between items-center pt-2 border-t border-zinc-200 dark:border-zinc-800/80 text-xs">
            <span className="text-zinc-500 font-semibold">
              총 <strong className="text-sky-500 font-black">{filteredSongs.length}</strong>개 곡 검색됨
            </span>

            <div className="flex items-center gap-2">
              <span className="text-zinc-400 font-bold">정렬:</span>
              <select
                value={sortOption}
                onChange={(e) => setSortOption(e.target.value as SortOption)}
                className="bg-zinc-100 dark:bg-zinc-800 px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-bold outline-none cursor-pointer"
              >
                <option value="const_desc">상수 높은순</option>
                <option value="const_asc">상수 낮은순</option>
                {playerData && (
                  <>
                    <option value="my_rating_desc">내 레이팅 높은순</option>
                    <option value="my_score_desc">내 스코어 높은순</option>
                  </>
                )}
                <option value="title">곡명 가나다/ABC순</option>
                <option value="bpm">BPM 높은순</option>
              </select>
            </div>
          </div>
        </div>

        {/* 곡 카드 목록 그리드 */}
        {sortedSongs.length === 0 ? (
          <div className="text-center py-24 bg-white/50 dark:bg-zinc-900/50 rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800">
            <div className="text-3xl mb-2">🔍</div>
            <p className="text-sm font-bold text-zinc-500">
              일치하는 곡을 찾을 수 없습니다.
            </p>
            <p className="text-xs text-zinc-400 mt-1">
              다른 검색어(한국어 음차, 원제)나 필터 조건을 변경해 보세요.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
              {visibleSongs.map((song) => {
                const aliases = SONG_ALIASES[song.title];
                const primaryAlias = aliases && aliases.length > 0 ? aliases[0] : null;
                const songScores = playerData ? getUserScoresForSong(scoreIndex, song) : {};
                const relevant = getRelevantUserScore(song);
                const relevantRank = relevant ? getScoreRank(relevant.score.score) : null;

                return (
                  <div
                    key={song.id || song.idx}
                    onClick={() => setSelectedSong(song)}
                    className="group relative flex flex-col justify-between p-3 rounded-2xl bg-white/90 dark:bg-zinc-900/90 backdrop-blur-sm border border-zinc-200/90 dark:border-zinc-800/90 hover:border-sky-500/60 dark:hover:border-sky-500/60 shadow-xs hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 cursor-pointer overflow-hidden"
                  >
                    {/* 상단: 자켓 + 곡 기본 정보 */}
                    <div className="flex gap-3 items-start mb-2.5">
                      <div className="w-16 h-16 shrink-0 rounded-xl overflow-hidden bg-zinc-200 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700/60 shadow-sm relative">
                        <SongJacket songId={song.img} title={song.title} />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                          <span className="text-[10px] font-black px-1.5 py-0.2 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                            {song.genre}
                          </span>
                          {song.bpm ? (
                            <span className="text-[10px] font-mono text-zinc-400">
                              BPM {song.bpm}
                            </span>
                          ) : null}
                        </div>

                        <h2
                          title={song.title}
                          className="text-xs sm:text-sm font-black text-zinc-900 dark:text-white truncate leading-tight"
                        >
                          {song.title}
                        </h2>

                        {primaryAlias && (
                          <p className="text-[10px] font-bold text-sky-600 dark:text-sky-400 truncate mt-0.5">
                            {primaryAlias}
                          </p>
                        )}

                        <p
                          title={song.artist}
                          className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5"
                        >
                          {song.artist}
                        </p>
                      </div>
                    </div>

                    {/* 내 기록 미니 스트립 */}
                    {relevant && relevantRank && (
                      <div className="mb-2 px-2.5 py-1.5 rounded-xl bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200/70 dark:border-sky-800/50 flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className={`text-[9px] font-black px-1.5 py-0.2 rounded shrink-0 ${diffColorMap[relevant.diff].bg}`}>
                            {relevant.diff}
                          </span>
                          <span className="font-mono font-black text-zinc-900 dark:text-zinc-100 text-[11.5px]">
                            {relevant.score.score.toLocaleString()}
                          </span>
                          <span className={`text-[8.5px] font-black px-1 py-0.2 rounded shrink-0 ${relevantRank.badgeBg}`}>
                            {relevantRank.rank}
                          </span>
                          {relevant.score.isAllJustice ? (
                            <span className="text-[8.5px] font-black px-1 py-0.2 rounded bg-amber-400 text-zinc-950 shrink-0">
                              AJ
                            </span>
                          ) : relevant.score.isFullCombo ? (
                            <span className="text-[8.5px] font-black px-1 py-0.2 rounded bg-emerald-500 text-white shrink-0">
                              FC
                            </span>
                          ) : null}
                        </div>
                        <span className="text-[10.5px] font-black text-amber-500 shrink-0 font-mono">
                          RT {relevant.rating.toFixed(2)}
                        </span>
                      </div>
                    )}

                    {/* 하단: 난이도별 상수 뱃지 스트립 (maishift 스타일) */}
                    <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800/80 grid grid-cols-4 sm:grid-cols-5 gap-1">
                      {(["BAS", "ADV", "EXP", "MAS", "ULT"] as DiffKey[]).map((diff) => {
                        const chart = song.charts ? song.charts[diff] : null;
                        if (!chart && diff === "ULT") return null;

                        const style = diffColorMap[diff];
                        const constVal = chart?.const ? chart.const.toFixed(1) : chart?.level ? `${chart.level}.0` : "-";
                        const diffUserScore = songScores[diff];
                        const diffRank = diffUserScore ? getScoreRank(diffUserScore.score) : null;

                        return (
                          <div
                            key={diff}
                            className={`flex flex-col items-center justify-center py-1 px-1 rounded-lg ${
                              chart
                                ? diffUserScore
                                  ? "bg-sky-50/70 dark:bg-sky-950/30 border border-sky-300/70 dark:border-sky-700/60"
                                  : "bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200/60 dark:border-zinc-800/60"
                                : "opacity-30"
                            }`}
                          >
                            <span className="text-[8px] font-black tracking-tight text-zinc-400 uppercase">
                              {diff}
                            </span>
                            <span
                              className={`text-[11px] font-mono font-black ${
                                chart ? style.text : "text-zinc-400"
                              }`}
                            >
                              {constVal}
                            </span>
                            {diffRank ? (
                              <span className={`text-[7.5px] font-black leading-tight ${diffRank.colorClass}`}>
                                {diffRank.rank}
                                {diffUserScore?.isAllJustice ? "·AJ" : diffUserScore?.isFullCombo ? "·FC" : ""}
                              </span>
                            ) : (
                              <span className="text-[8px] font-semibold text-zinc-400">
                                {chart?.levelDisplay || "-"}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 더보기 버튼 */}
            {visibleSongs.length < sortedSongs.length && (
              <div className="text-center mt-8">
                <button
                  onClick={() => setPageLimit((prev) => prev + 36)}
                  className="px-6 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-black text-sm shadow-md transition-all cursor-pointer"
                >
                  더 보기 ({visibleSongs.length} / {sortedSongs.length})
                </button>
              </div>
            )}
          </>
        )}
      </main>

      {/* 곡 상세 모달 (SDVX.in 및 YouTube @chunithm_humen 연동 + 내 전 난이도 기록) */}
      <SongDetailModal
        isOpen={!!selectedSong}
        onClose={() => setSelectedSong(null)}
        song={selectedSong}
        userScores={selectedSong && playerData ? getUserScoresForSong(scoreIndex, selectedSong) : undefined}
        hasSyncedData={!!playerData}
        initialDiff={targetDiff !== "ALL" ? targetDiff : "MAS"}
      />

      {/* 데이터 출처 및 저작권 푸터 */}
      <Footer />

      {/* 모바일 하단 네비게이션 바 */}
      <BottomNav />
    </div>
  );
}
