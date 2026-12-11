"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useDarkMode } from "../../hooks/useDarkMode";
import { useSongDB } from "../../hooks/useSongDB";
import { usePlayerData } from "../../hooks/usePlayerData";
import { getJacketUrl } from "../../lib/proxy";
import { matchSongSearch } from "../../lib/koreanSearch";
import {
  buildUserScoreIndex,
  getScoreRank,
  getUserScoreForChart,
  getUserScoresForSong,
} from "../../lib/rating";
import { SAMPLE_PLAYER_DATA } from "../../lib/sampleProfile";
import type { ChartScore, SongItem } from "../../lib/types";
import SongDetailModal from "../../components/SongDetailModal";
import Footer from "../../components/Footer";
import BottomNav from "../../components/BottomNav";

const TARGET_LEVELS = [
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
];

type StatusFilter = "ALL" | "PLAYED" | "UNPLAYED" | "SSS_PLUS" | "SSS" | "AJ";

const STATUS_OPTIONS: { key: StatusFilter; label: string }[] = [
  { key: "ALL", label: "전체" },
  { key: "PLAYED", label: "플레이한 곡" },
  { key: "UNPLAYED", label: "미플레이" },
  { key: "SSS_PLUS", label: "SSS+" },
  { key: "SSS", label: "SSS 이상" },
  { key: "AJ", label: "AJ" },
];

interface LevelChartEntry {
  song: SongItem;
  chartConst: number;
  levelDisplay: string;
  diff: "MAS" | "ULT" | "EXP";
  userScore?: ChartScore;
}

interface LevelSummary {
  levelDisplay: string;
  totalCharts: number;
  playedCount: number;
  sssPlusCount: number;
  sssCount: number;
  ajCount: number;
  fcCount: number;
  songs: LevelChartEntry[];
}

function DistJacket({ songId, title }: { songId?: string; title: string }) {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    setStage(0);
  }, [songId]);

  const src = getJacketUrl(songId, stage);
  return src && stage < 2 ? (
    <img
      src={src}
      width={48}
      height={48}
      crossOrigin="anonymous"
      alt={title}
      className="w-full h-full object-cover"
      onError={() => setStage((prev) => prev + 1)}
      loading="lazy"
    />
  ) : (
    <div className="w-full h-full flex items-center justify-center font-bold text-zinc-400">
      ♪
    </div>
  );
}

export default function LevelDistributionPage() {
  const [selectedLevel, setSelectedLevel] = useState<string>("14+");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [searchAllLevels, setSearchAllLevels] = useState<boolean>(true);
  const [useSamplePreview, setUseSamplePreview] = useState<boolean>(false);
  const { isDarkMode, toggleDarkMode } = useDarkMode();

  const { songs: allSongs, version: dbVersion } = useSongDB();
  const { playerData, scoreIndex, loading } = usePlayerData();

  const activePlayerData = playerData || (useSamplePreview ? SAMPLE_PLAYER_DATA : null);
  const activeScoreIndex = useMemo(() => {
    if (playerData) return scoreIndex;
    if (useSamplePreview) return buildUserScoreIndex(SAMPLE_PLAYER_DATA);
    return scoreIndex;
  }, [playerData, scoreIndex, useSamplePreview, dbVersion]);

  // 모달 상태
  const [modalSong, setModalSong] = useState<SongItem | null>(null);
  const [modalScore, setModalScore] = useState<ChartScore | null>(null);
  const [modalDiff, setModalDiff] = useState<string>("MAS");

  // 각 레벨별 통계 집계 (playerData.score 전체 기록 반영)
  const levelDataMap = useMemo(() => {
    const map: Record<string, LevelSummary> = {};

    TARGET_LEVELS.forEach((lvl) => {
      map[lvl] = {
        levelDisplay: lvl,
        totalCharts: 0,
        playedCount: 0,
        sssPlusCount: 0,
        sssCount: 0,
        ajCount: 0,
        fcCount: 0,
        songs: [],
      };
    });

    allSongs.forEach((song) => {
      if (!song.charts) return;

      const diffsToCheck: ("MAS" | "ULT" | "EXP")[] = ["MAS", "ULT", "EXP"];
      diffsToCheck.forEach((diff) => {
        const chart = song.charts ? song.charts[diff] : null;
        if (!chart || !chart.levelDisplay) return;

        const lvl = chart.levelDisplay;
        if (map[lvl]) {
          const userScore = activePlayerData
            ? getUserScoreForChart(activeScoreIndex, song, diff)
            : undefined;

          map[lvl].totalCharts++;
          if (userScore) {
            map[lvl].playedCount++;
            if (userScore.score >= 1009000) map[lvl].sssPlusCount++;
            if (userScore.score >= 1007500) map[lvl].sssCount++;
            if (userScore.isAllJustice) map[lvl].ajCount++;
            if (userScore.isFullCombo) map[lvl].fcCount++;
          }

          map[lvl].songs.push({
            song,
            chartConst: chart.const || chart.level || 0,
            levelDisplay: lvl,
            diff,
            userScore,
          });
        }
      });
    });

    Object.values(map).forEach((summary) => {
      summary.songs.sort((a, b) => b.chartConst - a.chartConst);
    });

    return map;
  }, [allSongs, activePlayerData, activeScoreIndex]);

  const activeLevelSummary = levelDataMap[selectedLevel];
  const isCrossLevelSearch = searchQuery.trim() !== "" && searchAllLevels;

  // 검색 및 기록 상태 필터링 적용 리스트
  const displayedChartEntries = useMemo(() => {
    let source: LevelChartEntry[] = [];

    if (isCrossLevelSearch) {
      for (const lvl of TARGET_LEVELS) {
        source.push(...(levelDataMap[lvl]?.songs || []));
      }
      source.sort((a, b) => b.chartConst - a.chartConst);
    } else {
      source = activeLevelSummary?.songs || [];
    }

    return source.filter(({ song, userScore }) => {
      if (searchQuery.trim() !== "" && !matchSongSearch(song, searchQuery)) {
        return false;
      }

      if (activePlayerData && statusFilter !== "ALL") {
        if (statusFilter === "PLAYED" && !userScore) return false;
        if (statusFilter === "UNPLAYED" && userScore) return false;
        if (statusFilter === "SSS_PLUS" && (!userScore || userScore.score < 1009000)) return false;
        if (statusFilter === "SSS" && (!userScore || userScore.score < 1007500)) return false;
        if (statusFilter === "AJ" && (!userScore || !userScore.isAllJustice)) return false;
      }

      return true;
    });
  }, [isCrossLevelSearch, levelDataMap, activeLevelSummary, searchQuery, statusFilter, activePlayerData]);

  return (
    <div className="min-h-screen text-zinc-900 dark:text-zinc-100 font-sans transition-colors duration-300 flex flex-col pb-20 sm:pb-0">
      {/* 상단 네비게이션 */}
      <header className="sticky top-0 z-40 backdrop-blur-md bg-white/75 dark:bg-zinc-950/75 border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="max-w-7xl mx-auto px-4 h-16 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="text-lg font-black tracking-tighter bg-linear-to-r from-sky-500 via-indigo-500 to-purple-500 bg-clip-text text-transparent"
            >
              CHUNITHM SHIFT
            </Link>
            <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 font-black border border-emerald-200 dark:border-emerald-800/60">
              레벨별 분포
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
              href="/songs"
              className="px-3 py-1.5 text-xs sm:text-sm font-bold text-zinc-700 dark:text-zinc-200 hover:text-sky-500 transition hidden md:inline-flex"
            >
              상수표
            </Link>
            <Link
              href="/stats"
              className="px-3 py-1.5 text-xs sm:text-sm font-bold text-zinc-700 dark:text-zinc-200 hover:text-sky-500 transition hidden md:inline-flex"
            >
              통계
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
        <div className="mb-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              레벨별 달성률 분포 &amp; 상수 일람
            </h1>
            {playerData && (
              <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60">
                ✓ 전체 플레이 기록 {scoreIndex.allPlayed.length.toLocaleString()}건 반영됨
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
            CHUNITHM 각 레벨 구간(11 ~ 15+)별 채보 달성률과 보면 상수 일람을 확인하고, 곡명으로 내 기록을 바로 검색하세요.
          </p>
        </div>

        {/* 비로그인 안내 배너 */}
        {!playerData && !loading && (
          <div className="mb-6 p-4 rounded-2xl bg-sky-50/90 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs sm:text-sm font-black text-sky-900 dark:text-sky-200">
                {useSamplePreview
                  ? "👀 샘플 데이터(SHIFT★DEMO) 기준 레벨별 달성률 미리보기 중입니다."
                  : "로그인 후 북마크릿으로 동기화하면 레벨별 내 달성률이 표시됩니다."}
              </p>
              <p className="text-[11px] text-sky-700 dark:text-sky-400 mt-0.5">
                각 레벨의 채보 목록과 상수는 로그인 없이도 바로 조회할 수 있습니다.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => setUseSamplePreview((prev) => !prev)}
                className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-zinc-950 text-xs font-black transition cursor-pointer"
              >
                {useSamplePreview ? "샘플 미리보기 끄기" : "👀 샘플 기록 미리보기"}
              </button>
              <Link
                href="/"
                className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-black transition"
              >
                로그인하고 내 기록 보기 →
              </Link>
            </div>
          </div>
        )}

        {loading ? (
          <div className="flex flex-col items-center justify-center h-[50vh]">
            <div className="w-10 h-10 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin mb-4" />
            <p className="text-zinc-500 font-bold text-sm">레벨별 통계를 집계하고 있습니다...</p>
          </div>
        ) : (
          <div className="flex flex-col gap-6 sm:gap-8">
            {/* 1. 레벨별 달성률 매트릭스 카드 그리드 (maishift 스타일) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {TARGET_LEVELS.map((lvl) => {
                const data = levelDataMap[lvl];
                const isSelected = selectedLevel === lvl && !isCrossLevelSearch;
                const sssPct = data.totalCharts > 0 ? ((data.sssCount / data.totalCharts) * 100).toFixed(0) : "0";
                const ajPct = data.totalCharts > 0 ? ((data.ajCount / data.totalCharts) * 100).toFixed(0) : "0";

                return (
                  <button
                    key={lvl}
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelectedLevel(lvl);
                      if (searchQuery.trim() !== "") {
                        setSearchAllLevels(false);
                      }
                    }}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? "bg-sky-50 dark:bg-sky-950/40 border-sky-500 shadow-md ring-2 ring-sky-500/30"
                        : "bg-white/80 dark:bg-zinc-900/80 border-zinc-200/90 dark:border-zinc-800/90 hover:border-zinc-400 dark:hover:border-zinc-700"
                    }`}
                  >
                    <div className="flex justify-between items-start mb-2">
                      <span className="text-xl font-black text-zinc-900 dark:text-white">
                        Lv. {lvl}
                      </span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                        {data.playedCount}/{data.totalCharts}
                      </span>
                    </div>

                    <div className="space-y-1 mb-3 text-[11px] font-bold">
                      <div className="flex justify-between text-amber-600 dark:text-amber-400">
                        <span>AJ</span>
                        <span>{data.ajCount}곡 ({ajPct}%)</span>
                      </div>
                      <div className="flex justify-between text-yellow-600 dark:text-yellow-400">
                        <span>SSS 이상</span>
                        <span>{data.sssCount}곡 ({sssPct}%)</span>
                      </div>
                    </div>

                    {/* 프로그레스 바 */}
                    <div className="w-full h-2 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden flex">
                      <div
                        style={{ width: `${ajPct}%` }}
                        className="bg-amber-400 h-full"
                        title={`AJ: ${ajPct}%`}
                      />
                      <div
                        style={{ width: `${Math.max(0, Number(sssPct) - Number(ajPct))}%` }}
                        className="bg-yellow-400 h-full"
                        title={`SSS: ${sssPct}%`}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* 2. 선택된 레벨의 세부 곡 서열표 + 곡 검색 & 상태 필터 */}
            {activeLevelSummary && (
              <div className="bg-white/80 dark:bg-zinc-900/80 backdrop-blur-sm p-5 sm:p-6 rounded-2xl border border-zinc-200/90 dark:border-zinc-800/90 shadow-sm">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-5 pb-4 border-b border-zinc-200 dark:border-zinc-800">
                  <div>
                    <h2 className="text-xl font-black flex items-center gap-2">
                      <span className="text-sky-500 font-mono">
                        {isCrossLevelSearch ? "전체 레벨 (Lv.11~15+)" : `Lv. ${activeLevelSummary.levelDisplay}`}
                      </span>
                      <span>상세 서열표</span>
                    </h2>
                    <p className="text-xs text-zinc-400 mt-1">
                      {isCrossLevelSearch
                        ? `전체 레벨 검색 결과 ${displayedChartEntries.length}개 채보 표시 중`
                        : `총 ${activeLevelSummary.totalCharts}개 채보 중 ${activeLevelSummary.playedCount}개 플레이 • 상수 높은순 정렬`}
                    </p>
                  </div>

                  {!isCrossLevelSearch && (
                    <div className="flex items-center gap-4 text-xs font-bold flex-wrap">
                      <span className="flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded bg-amber-400 inline-block" />
                        <span>AJ: {activeLevelSummary.ajCount}</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded bg-yellow-400 inline-block" />
                        <span>SSS: {activeLevelSummary.sssCount}</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded bg-zinc-300 dark:bg-zinc-700 inline-block" />
                        <span>미플레이: {activeLevelSummary.totalCharts - activeLevelSummary.playedCount}</span>
                      </span>
                    </div>
                  )}
                </div>

                {/* 서열표 내 곡 검색 및 기록 필터 */}
                <div className="flex flex-col md:flex-row gap-3 mb-6">
                  <div className="relative flex-1">
                    <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-zinc-400 text-sm">
                      🔍
                    </div>
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        if (e.target.value.trim() === "") {
                          setSearchAllLevels(true);
                        }
                      }}
                      placeholder="곡명, 작곡가, 한글 통칭(예: 말쿠트, 포세이큰 테일) 검색..."
                      className="w-full pl-9 pr-9 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 focus:border-sky-500 outline-none text-xs sm:text-sm font-bold transition"
                    />
                    {searchQuery && (
                      <button
                        onClick={() => setSearchQuery("")}
                        className="absolute inset-y-0 right-3 flex items-center text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 text-xs cursor-pointer"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  {searchQuery.trim() !== "" && (
                    <button
                      onClick={() => setSearchAllLevels((prev) => !prev)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer shrink-0 ${
                        searchAllLevels
                          ? "bg-sky-600 text-white border-sky-600"
                          : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700"
                      }`}
                    >
                      {searchAllLevels ? "✓ 전체 레벨에서 검색 중" : `Lv.${selectedLevel}만 검색`}
                    </button>
                  )}

                  {activePlayerData && (
                    <div className="flex items-center gap-1 flex-wrap">
                      {STATUS_OPTIONS.map((opt) => (
                        <button
                          key={opt.key}
                          onClick={() => setStatusFilter(opt.key)}
                          aria-pressed={statusFilter === opt.key}
                          className={`px-2.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                            statusFilter === opt.key
                              ? "bg-emerald-600 text-white shadow-xs"
                              : "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* 곡 서열 그리드 */}
                {displayedChartEntries.length === 0 ? (
                  <div className="text-center py-16 text-zinc-400 text-sm font-bold">
                    조건에 해당하는 채보가 없습니다.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                    {displayedChartEntries.map(({ song, chartConst, levelDisplay, diff, userScore }, index) => {
                      const isPlayed = !!userScore;
                      const { rank, badgeBg } = userScore ? getScoreRank(userScore.score) : { rank: "-", badgeBg: "" };

                      return (
                        <div
                          key={`${song.id || song.idx}-${diff}-${levelDisplay}-${index}`}
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            setModalSong(song);
                            setModalScore(userScore || null);
                            setModalDiff(diff);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setModalSong(song);
                              setModalScore(userScore || null);
                              setModalDiff(diff);
                            }
                          }}
                          className={`flex items-center gap-3 p-3 rounded-xl border transition-all cursor-pointer hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                            isPlayed
                              ? "bg-zinc-50/90 dark:bg-zinc-950/60 border-zinc-200/80 dark:border-zinc-800/80 shadow-xs"
                              : "bg-white/40 dark:bg-zinc-900/40 border-zinc-200/40 dark:border-zinc-800/40 opacity-75 hover:opacity-100"
                          }`}
                        >
                          {/* 자켓 이미지 */}
                          <div className="w-12 h-12 shrink-0 rounded-lg overflow-hidden bg-zinc-200 dark:bg-zinc-800 relative">
                            <DistJacket songId={song.img} title={song.title} />
                            <span
                              className={`absolute bottom-0 inset-x-0 text-[7px] text-center font-black text-white ${
                                diff === "MAS"
                                  ? "bg-purple-600"
                                  : diff === "ULT"
                                  ? "bg-zinc-950 text-amber-400 border-t border-amber-400/50"
                                  : "bg-red-500"
                              }`}
                            >
                              {diff}
                            </span>
                          </div>

                          {/* 곡 메타 및 내 성과 */}
                          <div className="flex-1 min-w-0 flex flex-col justify-between h-12">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[10px] font-black text-amber-500 font-mono">
                                {isCrossLevelSearch ? `Lv.${levelDisplay} · ` : ""}상수 {chartConst.toFixed(1)}
                              </span>
                              <span className="text-[9px] font-bold text-zinc-400 truncate max-w-[80px]">
                                {song.genre}
                              </span>
                            </div>

                            <div
                              title={song.title}
                              className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate"
                            >
                              {song.title}
                            </div>

                            {/* 내 기록 표시 라인 */}
                            <div className="flex items-center justify-between mt-auto">
                              {isPlayed && userScore ? (
                                <>
                                  <span className="text-[10px] font-mono font-bold text-zinc-700 dark:text-zinc-300">
                                    {userScore.score.toLocaleString()}
                                  </span>
                                  <div className="flex items-center gap-1">
                                    <span className={`text-[8px] font-black px-1 rounded ${badgeBg}`}>
                                      {rank}
                                    </span>
                                    {userScore.isAllJustice ? (
                                      <span className="text-[8px] font-black px-1 rounded bg-amber-400 text-zinc-950">
                                        AJ
                                      </span>
                                    ) : userScore.isFullCombo ? (
                                      <span className="text-[8px] font-black px-1 rounded bg-emerald-500 text-white">
                                        FC
                                      </span>
                                    ) : null}
                                  </div>
                                </>
                              ) : (
                                <span className="text-[10px] text-zinc-400 font-semibold">
                                  아직 플레이 기록 없음
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* 곡 상세 모달 (SDVX.in 및 YouTube @chunithm_humen 연동 + 전 난이도 기록) */}
      <SongDetailModal
        isOpen={!!modalSong}
        onClose={() => {
          setModalSong(null);
          setModalScore(null);
        }}
        song={modalSong}
        userScore={modalScore}
        userScores={
          modalSong && activePlayerData
            ? getUserScoresForSong(activeScoreIndex, modalSong)
            : undefined
        }
        hasSyncedData={!!activePlayerData}
        initialDiff={modalDiff}
      />

      {/* 데이터 출처 및 저작권 푸터 */}
      <Footer />

      {/* 모바일 하단 네비게이션 바 */}
      <BottomNav />
    </div>
  );
}
