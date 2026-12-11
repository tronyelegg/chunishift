"use client";

import { useState, useMemo } from "react";
import Link from "next/link";

import { useDarkMode } from "../../hooks/useDarkMode";
import { useSongDB } from "../../hooks/useSongDB";
import { usePlayerData } from "../../hooks/usePlayerData";
import {
  buildUserScoreIndex,
  calculateAverageRating,
  getConstant,
  getRatingTier,
  getScoreRank,
  getUserScoreForChart,
} from "../../lib/rating";
import { SAMPLE_PLAYER_DATA } from "../../lib/sampleProfile";
import type { ChartScore, DiffKey } from "../../lib/types";
import Footer from "../../components/Footer";
import BottomNav from "../../components/BottomNav";

type StatsScope = "rating" | "all";
type PlateDiff = "MAS" | "EXP" | "ULT";

interface VersionPlateSummary {
  version: string;
  orderVal: number;
  totalCharts: number;
  avgConst: number;
  maxConst: number;
  maxSongTitle: string;
  playedCount: number;
  fcCount: number;
  sssCount: number;
  sssPlusCount: number;
  ajCount: number;
}

export default function StatsPage() {
  const [scope, setScope] = useState<StatsScope>("rating");
  const [plateDiff, setPlateDiff] = useState<PlateDiff>("MAS");
  const [useSamplePreview, setUseSamplePreview] = useState<boolean>(false);

  const { isDarkMode, toggleDarkMode } = useDarkMode();
  const { songs: allSongs, version: dbVersion, meta: dbMeta } = useSongDB();
  const { playerData, scoreIndex, loading } = usePlayerData();

  const activePlayerData = playerData || (useSamplePreview ? SAMPLE_PLAYER_DATA : null);
  const activeScoreIndex = useMemo(() => {
    if (playerData) return scoreIndex;
    if (useSamplePreview) return buildUserScoreIndex(SAMPLE_PLAYER_DATA);
    return scoreIndex;
  }, [playerData, scoreIndex, useSamplePreview, dbVersion]);

  // 선택된 범위의 플레이 곡
  const userSongs: ChartScore[] = useMemo(() => {
    if (!activePlayerData) return [];
    if (scope === "all") {
      return activeScoreIndex.allPlayed;
    }
    return [...(activePlayerData.best || []), ...(activePlayerData.new || [])];
  }, [activePlayerData, scope, activeScoreIndex]);

  // 유저 성과 및 클리어 램프 지표 계산
  const stats = useMemo(() => {
    if (userSongs.length === 0) return null;

    let totalScore = 0;
    let totalConst = 0;
    let constCount = 0;
    let maxScore = 0;
    let ajCount = 0;
    let ajcCount = 0;
    let fcCount = 0;
    let fullChainCount = 0;
    let sssPlusCount = 0;
    let sssCount = 0;

    const rankCounts: Record<string, number> = {
      "SSS+": 0,
      SSS: 0,
      "SS+": 0,
      SS: 0,
      "S+": 0,
      S: 0,
      기타: 0,
    };

    const genreCounts: Record<string, number> = {};

    userSongs.forEach((song) => {
      totalScore += song.score;
      if (song.score > maxScore) maxScore = song.score;

      const c = getConstant(song);
      if (c) {
        totalConst += c;
        constCount++;
      }

      if (song.isAllJustice) ajCount++;
      if (song.score === 1010000) ajcCount++;
      if (song.isFullCombo || song.isAllJustice) fcCount++;
      if ((song.fullChainLv || 0) > 0) fullChainCount++;
      if (song.score >= 1009000) sssPlusCount++;
      if (song.score >= 1007500) sssCount++;

      const { rank } = getScoreRank(song.score);
      if (rankCounts[rank] !== undefined) {
        rankCounts[rank]++;
      } else {
        rankCounts["기타"]++;
      }

      const meta = allSongs.find(
        (s) => (song.idx && s.idx === song.idx) || s.title === song.title
      );
      const genre = meta?.genre || "기타";
      genreCounts[genre] = (genreCounts[genre] || 0) + 1;
    });

    const avgScore = Math.round(totalScore / userSongs.length);
    const avgConst = constCount > 0 ? (totalConst / constCount).toFixed(2) : "-";
    const avgRating = calculateAverageRating(userSongs);

    return {
      totalSongs: userSongs.length,
      avgScore,
      maxScore,
      avgConst,
      avgRating,
      ajCount,
      ajcCount,
      fcCount,
      fullChainCount,
      sssPlusCount,
      sssCount,
      rankCounts,
      genreCounts,
    };
  }, [userSongs, allSongs, dbVersion]);

  // 버전별 플레이트(極·将·神) 진행도 및 난이도 일람
  const versionPlates: VersionPlateSummary[] = useMemo(() => {
    const groups = new Map<
      string,
      {
        orderVal: number;
        totalCharts: number;
        constSum: number;
        constCount: number;
        maxConst: number;
        maxSongTitle: string;
        playedCount: number;
        fcCount: number;
        sssCount: number;
        sssPlusCount: number;
        ajCount: number;
      }
    >();

    for (const song of allSongs) {
      const ver = song.releaseVersion || "CHUNITHM";
      const orderVal = Number(song.releaseVersionValue || 0);
      const chart = song.charts?.[plateDiff as DiffKey];
      if (!chart) continue;

      if (!groups.has(ver)) {
        groups.set(ver, {
          orderVal,
          totalCharts: 0,
          constSum: 0,
          constCount: 0,
          maxConst: 0,
          maxSongTitle: "",
          playedCount: 0,
          fcCount: 0,
          sssCount: 0,
          sssPlusCount: 0,
          ajCount: 0,
        });
      }

      const g = groups.get(ver)!;
      g.totalCharts++;
      const cVal = chart.const || chart.level || 0;
      if (cVal > 0) {
        g.constSum += cVal;
        g.constCount++;
        if (cVal > g.maxConst) {
          g.maxConst = cVal;
          g.maxSongTitle = song.title;
        }
      }

      if (activePlayerData) {
        const userScore = getUserScoreForChart(activeScoreIndex, song, plateDiff);
        if (userScore && userScore.score > 0) {
          g.playedCount++;
          if (userScore.isFullCombo || userScore.isAllJustice) g.fcCount++;
          if (userScore.score >= 1007500) g.sssCount++;
          if (userScore.score >= 1009000) g.sssPlusCount++;
          if (userScore.isAllJustice) g.ajCount++;
        }
      }
    }

    return Array.from(groups.entries())
      .map(([version, g]) => ({
        version,
        orderVal: g.orderVal,
        totalCharts: g.totalCharts,
        avgConst: g.constCount > 0 ? g.constSum / g.constCount : 0,
        maxConst: g.maxConst,
        maxSongTitle: g.maxSongTitle,
        playedCount: g.playedCount,
        fcCount: g.fcCount,
        sssCount: g.sssCount,
        sssPlusCount: g.sssPlusCount,
        ajCount: g.ajCount,
      }))
      .sort((a, b) => b.orderVal - a.orderVal);
  }, [allSongs, plateDiff, activePlayerData, activeScoreIndex]);

  const maxDbConst = useMemo(() => {
    let maxC = 0;
    let chartCount = 0;
    for (const s of allSongs) {
      if (!s.charts) continue;
      for (const c of Object.values(s.charts)) {
        if (c) {
          chartCount++;
          if (c.const && c.const > maxC) maxC = c.const;
        }
      }
    }
    return { maxC, chartCount };
  }, [allSongs]);

  const ratingTier = useMemo(() => {
    return getRatingTier(activePlayerData?.rating || 0);
  }, [activePlayerData?.rating]);

  const dbDateStr = dbMeta.generatedAt
    ? dbMeta.generatedAt.substring(0, 10)
    : "2026-12-06";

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
            <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 font-black border border-indigo-200 dark:border-indigo-800/60">
              통계 &amp; 플레이트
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
              <span aria-hidden="true">{isDarkMode ? "☀️" : "🌙"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto w-full px-4 py-6 sm:py-8">
        <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight mb-2">
              플레이어 통계 &amp; 버전별 플레이트
            </h1>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
              플레이어 레이팅·클리어 램프 지표와 CHUNITHM 전 버전별 플레이트(極·将·神) 달성 현황을 확인하세요.
            </p>
          </div>

          {activePlayerData && (
            <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-900 p-1 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 self-start sm:self-auto">
              <button
                onClick={() => setScope("rating")}
                aria-pressed={scope === "rating"}
                className={`px-3 py-1.5 text-xs font-black rounded-lg transition cursor-pointer ${
                  scope === "rating"
                    ? "bg-white dark:bg-zinc-800 text-sky-600 dark:text-sky-400 shadow-xs"
                    : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                }`}
              >
                레이팅 대상 (B30+N20)
              </button>
              <button
                onClick={() => setScope("all")}
                aria-pressed={scope === "all"}
                className={`px-3 py-1.5 text-xs font-black rounded-lg transition cursor-pointer ${
                  scope === "all"
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                }`}
              >
                전체 플레이 기록 ({activeScoreIndex.allPlayed.length.toLocaleString()})
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-6">
          {/* 비로그인 안내 / 샘플 미리보기 토글 */}
          {!playerData && !loading && (
            <div className="p-4 sm:p-5 rounded-2xl bg-sky-50/90 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs sm:text-sm font-black text-sky-900 dark:text-sky-200">
                  {useSamplePreview
                    ? "👀 샘플 데이터(SHIFT★DEMO) 기준 통계 미리보기 중입니다."
                    : "Google 로그인 및 북마크릿 동기화 후 내 개인 통계와 플레이트 진행도를 확인할 수 있습니다."}
                </p>
                <p className="text-[11px] text-sky-700 dark:text-sky-400 mt-0.5">
                  아래 버전별 플레이트 서열표와 악곡 DB 현황은 로그인 없이도 바로 조회할 수 있습니다.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setUseSamplePreview((prev) => !prev)}
                  className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-zinc-950 text-xs font-black transition cursor-pointer"
                >
                  {useSamplePreview ? "샘플 미리보기 끄기" : "👀 샘플 통계 미리보기"}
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

          {/* 개인 성과 통계 섹션 (로그인 또는 샘플 활성화 시) */}
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12">
              <div className="w-8 h-8 border-3 border-sky-500 border-t-transparent rounded-full animate-spin mb-3" />
              <p className="text-zinc-500 font-bold text-xs">사용자 통계를 불러오는 중입니다...</p>
            </div>
          ) : stats ? (
            <>
              {/* 1. 핵심 지표 카드 4종 */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="p-5 rounded-2xl bg-white/85 dark:bg-zinc-900/85 backdrop-blur-sm border border-zinc-200/90 dark:border-zinc-800/90 shadow-sm flex flex-col justify-between">
                  <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                    MAX RATING
                  </span>
                  <div className="my-2">
                    <div className={`text-3xl sm:text-4xl font-black tracking-tight ${ratingTier.textClass}`}>
                      {activePlayerData?.rating ? activePlayerData.rating.toFixed(2) : "0.00"}
                    </div>
                    <span className={`text-[10px] font-black px-2 py-0.5 rounded ${ratingTier.badgeClass} inline-block mt-1`}>
                      {ratingTier.tierName}
                    </span>
                  </div>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-semibold">
                    Avg: {stats.avgRating.toFixed(2)}
                  </span>
                </div>

                <div className="p-5 rounded-2xl bg-white/85 dark:bg-zinc-900/85 backdrop-blur-sm border border-zinc-200/90 dark:border-zinc-800/90 shadow-sm flex flex-col justify-between">
                  <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                    평균 스코어
                  </span>
                  <div className="my-2">
                    <div className="text-3xl sm:text-4xl font-mono font-black tracking-tight text-zinc-900 dark:text-white">
                      {stats.avgScore.toLocaleString()}
                    </div>
                    <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 inline-block mt-1">
                      최고 점수: {stats.maxScore.toLocaleString()}
                    </span>
                  </div>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-semibold">
                    대상: {stats.totalSongs.toLocaleString()}개 채보 ({scope === "all" ? "전체 기록" : "B30+N20"})
                  </span>
                </div>

                <div className="p-5 rounded-2xl bg-white/85 dark:bg-zinc-900/85 backdrop-blur-sm border border-zinc-200/90 dark:border-zinc-800/90 shadow-sm flex flex-col justify-between">
                  <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                    평균 보면 상수
                  </span>
                  <div className="my-2">
                    <div className="text-3xl sm:text-4xl font-mono font-black tracking-tight text-amber-500">
                      {stats.avgConst}
                    </div>
                    <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 inline-block mt-1">
                      {scope === "all" ? "전체 플레이 채보 기준" : "Best/New 대상곡 기준"}
                    </span>
                  </div>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-semibold">
                    플레이어 레벨: Lv.{activePlayerData?.level || 0}
                  </span>
                </div>

                <div className="p-5 rounded-2xl bg-white/85 dark:bg-zinc-900/85 backdrop-blur-sm border border-zinc-200/90 dark:border-zinc-800/90 shadow-sm flex flex-col justify-between">
                  <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                    AJ &amp; FC 달성률
                  </span>
                  <div className="my-2 flex items-baseline gap-3">
                    <div>
                      <span className="text-xs font-bold text-amber-500">AJ </span>
                      <strong className="text-2xl sm:text-3xl font-black text-amber-500">{stats.ajCount}</strong>
                    </div>
                    <div className="h-6 w-px bg-zinc-200 dark:bg-zinc-800" />
                    <div>
                      <span className="text-xs font-bold text-emerald-500">FC </span>
                      <strong className="text-2xl sm:text-3xl font-black text-emerald-500">{stats.fcCount}</strong>
                    </div>
                  </div>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-semibold">
                    AJ 비율: {((stats.ajCount / stats.totalSongs) * 100).toFixed(1)}%
                  </span>
                </div>
              </div>

              {/* 2. 클리어 램프 요약 스트립 */}
              <div className="p-5 rounded-2xl bg-white/85 dark:bg-zinc-900/85 backdrop-blur-sm border border-zinc-200/90 dark:border-zinc-800/90 shadow-sm">
                <h2 className="text-sm font-black mb-3 flex items-center justify-between">
                  <span>클리어 램프 현황 (Clear Lamp)</span>
                  <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
                    {stats.totalSongs.toLocaleString()}개 채보 기준
                  </span>
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50">
                    <span className="text-[10px] font-black text-amber-700 dark:text-amber-300">AJC (1,010,000)</span>
                    <div className="text-xl font-black text-amber-600 dark:text-amber-400 mt-0.5">{stats.ajcCount}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-yellow-50/70 dark:bg-yellow-950/30 border border-yellow-200 dark:border-yellow-800/50">
                    <span className="text-[10px] font-black text-yellow-700 dark:text-yellow-300">ALL JUSTICE</span>
                    <div className="text-xl font-black text-yellow-600 dark:text-yellow-400 mt-0.5">{stats.ajCount}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50">
                    <span className="text-[10px] font-black text-emerald-700 dark:text-emerald-300">FULL COMBO</span>
                    <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5">{stats.fcCount}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/50">
                    <span className="text-[10px] font-black text-indigo-700 dark:text-indigo-300">FULL CHAIN</span>
                    <div className="text-xl font-black text-indigo-600 dark:text-indigo-400 mt-0.5">{stats.fullChainCount}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-pink-50/70 dark:bg-pink-950/30 border border-pink-200 dark:border-pink-800/50">
                    <span className="text-[10px] font-black text-pink-700 dark:text-pink-300">SSS+ (1,009,000+)</span>
                    <div className="text-xl font-black text-pink-600 dark:text-pink-400 mt-0.5">{stats.sssPlusCount}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/50">
                    <span className="text-[10px] font-black text-sky-700 dark:text-sky-300">SSS (1,007,500+)</span>
                    <div className="text-xl font-black text-sky-600 dark:text-sky-400 mt-0.5">{stats.sssCount}</div>
                  </div>
                </div>
              </div>

              {/* 3. 랭크별 분포 & 선호 장르 */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="p-6 rounded-2xl bg-white/85 dark:bg-zinc-900/85 backdrop-blur-sm border border-zinc-200/90 dark:border-zinc-800/90 shadow-sm">
                  <h2 className="text-base font-black mb-4 flex items-center justify-between">
                    <span>달성 랭크 분포</span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400 font-bold">
                      {scope === "all" ? `전체 ${stats.totalSongs}채보 기준` : "Best 50 기준"}
                    </span>
                  </h2>

                  <div className="space-y-3">
                    {Object.entries(stats.rankCounts).map(([rank, count]) => {
                      const pct = ((count / stats.totalSongs) * 100).toFixed(1);
                      return (
                        <div key={rank}>
                          <div className="flex justify-between text-xs font-bold mb-1">
                            <span className="flex items-center gap-1.5">
                              <span className="w-12 font-black">{rank}</span>
                              <span className="text-zinc-500 dark:text-zinc-400 font-normal">({count}곡)</span>
                            </span>
                            <span className="font-mono text-zinc-600 dark:text-zinc-400">{pct}%</span>
                          </div>
                          <div className="w-full h-3 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                            <div
                              style={{ width: `${pct}%` }}
                              className={`h-full rounded-full transition-all duration-500 ${
                                rank === "SSS+"
                                  ? "bg-linear-to-r from-amber-400 via-pink-400 to-indigo-400"
                                  : rank === "SSS"
                                  ? "bg-amber-400"
                                  : rank === "SS+"
                                  ? "bg-yellow-400"
                                  : rank === "SS"
                                  ? "bg-yellow-500"
                                  : rank === "S+"
                                  ? "bg-emerald-400"
                                  : "bg-emerald-600"
                              }`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="p-6 rounded-2xl bg-white/85 dark:bg-zinc-900/85 backdrop-blur-sm border border-zinc-200/90 dark:border-zinc-800/90 shadow-sm">
                  <h2 className="text-base font-black mb-4 flex items-center justify-between">
                    <span>선호 장르 분포</span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400 font-bold">주력 장르 분석</span>
                  </h2>

                  <div className="space-y-3">
                    {Object.entries(stats.genreCounts).map(([genre, count]) => {
                      const pct = ((count / stats.totalSongs) * 100).toFixed(1);
                      return (
                        <div key={genre}>
                          <div className="flex justify-between text-xs font-bold mb-1">
                            <span className="flex items-center gap-1.5">
                              <span className="font-black truncate max-w-[150px]">{genre}</span>
                              <span className="text-zinc-500 dark:text-zinc-400 font-normal">({count}곡)</span>
                            </span>
                            <span className="font-mono text-zinc-600 dark:text-zinc-400">{pct}%</span>
                          </div>
                          <div className="w-full h-3 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                            <div
                              style={{ width: `${pct}%` }}
                              className="h-full bg-linear-to-r from-sky-500 to-indigo-500 rounded-full transition-all duration-500"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          ) : null}

          {/* 4. 버전별 플레이트 & 채보 일람 (비로그인/로그인 모두 표시) */}
          <section className="p-5 sm:p-6 rounded-2xl bg-white/85 dark:bg-zinc-900/85 backdrop-blur-sm border border-zinc-200/90 dark:border-zinc-800/90 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 pb-4 border-b border-zinc-200 dark:border-zinc-800">
              <div>
                <h2 className="text-lg font-black flex items-center gap-2">
                  <span aria-hidden="true">🏅</span>
                  <span>버전별 플레이트(極·将·神) &amp; 난이도 요약</span>
                </h2>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                  버전별 수록 채보 수, 평균·최고 상수와 내 FC(極) / SSS(将) / AJ(神) 달성 진행도를 확인하세요.
                </p>
              </div>

              <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-950 p-1 rounded-xl self-start sm:self-auto">
                {(["MAS", "EXP", "ULT"] as PlateDiff[]).map((d) => (
                  <button
                    key={d}
                    onClick={() => setPlateDiff(d)}
                    aria-pressed={plateDiff === d}
                    className={`px-3 py-1.5 text-xs font-black rounded-lg transition cursor-pointer ${
                      plateDiff === d
                        ? d === "MAS"
                          ? "bg-purple-600 text-white shadow-xs"
                          : d === "EXP"
                          ? "bg-red-500 text-white shadow-xs"
                          : "bg-zinc-950 text-amber-400 border border-amber-400 shadow-xs"
                        : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {versionPlates.map((vp) => {
                const fcPct = vp.totalCharts > 0 ? Math.round((vp.fcCount / vp.totalCharts) * 100) : 0;
                const sssPct = vp.totalCharts > 0 ? Math.round((vp.sssCount / vp.totalCharts) * 100) : 0;
                const ajPct = vp.totalCharts > 0 ? Math.round((vp.ajCount / vp.totalCharts) * 100) : 0;

                return (
                  <div
                    key={vp.version}
                    className="p-4 rounded-xl bg-zinc-50/90 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800/80 flex flex-col justify-between gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-black text-zinc-900 dark:text-white">
                            {vp.version}
                          </h3>
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                            {vp.totalCharts}채보
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-0.5 truncate">
                          평균 상수 <strong className="font-mono">{vp.avgConst.toFixed(2)}</strong> · 최고{" "}
                          <strong className="font-mono text-purple-600 dark:text-purple-400">
                            {vp.maxConst.toFixed(1)}
                          </strong>{" "}
                          ({vp.maxSongTitle})
                        </p>
                      </div>

                      <Link
                        href={`/songs?ver=${encodeURIComponent(vp.version)}&diff=${plateDiff}`}
                        className="text-[11px] font-black px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-sky-600 dark:text-sky-400 hover:border-sky-500 transition shrink-0"
                      >
                        곡 보기 ↗
                      </Link>
                    </div>

                    {activePlayerData ? (
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-[11px] font-bold flex-wrap gap-2">
                          <span className="text-emerald-600 dark:text-emerald-400">
                            極(FC): {vp.fcCount}/{vp.totalCharts} ({fcPct}%)
                          </span>
                          <span className="text-sky-600 dark:text-sky-400">
                            将(SSS): {vp.sssCount}/{vp.totalCharts} ({sssPct}%)
                          </span>
                          <span className="text-amber-600 dark:text-amber-400">
                            神(AJ): {vp.ajCount}/{vp.totalCharts} ({ajPct}%)
                          </span>
                        </div>
                        <div className="w-full h-2 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden flex">
                          <div
                            style={{ width: `${ajPct}%` }}
                            className="bg-amber-400 h-full"
                            title={`神(AJ): ${ajPct}%`}
                          />
                          <div
                            style={{ width: `${Math.max(0, sssPct - ajPct)}%` }}
                            className="bg-sky-500 h-full"
                            title={`将(SSS): ${sssPct}%`}
                          />
                          <div
                            style={{ width: `${Math.max(0, fcPct - sssPct)}%` }}
                            className="bg-emerald-500 h-full"
                            title={`極(FC): ${fcPct}%`}
                          />
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </section>

          {/* 5. CHUNITHM 전체 DB 통계 스트립 */}
          <div className="p-6 rounded-2xl bg-white/85 dark:bg-zinc-900/85 backdrop-blur-sm border border-zinc-200/90 dark:border-zinc-800/90 shadow-sm">
            <h2 className="text-base font-black mb-1">CHUNITHM 전체 악곡 DB 현황</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4">
              ChuniMaru API 기준일: <strong className="font-mono">{dbDateStr}</strong>
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/60 dark:border-zinc-800/60">
                <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 uppercase">총 수록곡 수</span>
                <div className="text-2xl font-black text-zinc-900 dark:text-white mt-1">
                  {allSongs.length.toLocaleString()}곡
                </div>
              </div>
              <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/60 dark:border-zinc-800/60">
                <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 uppercase">총 채보 수</span>
                <div className="text-2xl font-black text-sky-500 mt-1">
                  {maxDbConst.chartCount.toLocaleString()}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/60 dark:border-zinc-800/60">
                <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 uppercase">최고 상수</span>
                <div className="text-2xl font-black text-purple-500 mt-1">
                  Level {maxDbConst.maxC > 0 ? maxDbConst.maxC.toFixed(1) : "15.7"}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/60 dark:border-zinc-800/60">
                <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 uppercase">지원 버전</span>
                <div className="text-2xl font-black text-amber-500 mt-1">
                  {dbMeta.gameVersion || "Mate"}
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* 데이터 출처 및 저작권 푸터 */}
      <Footer />

      {/* 모바일 하단 네비게이션 바 */}
      <BottomNav />
    </div>
  );
}
