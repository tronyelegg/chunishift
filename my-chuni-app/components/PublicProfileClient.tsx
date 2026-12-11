"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase";
import { useDarkMode } from "../hooks/useDarkMode";
import { useSongDB } from "../hooks/useSongDB";
import {
  buildUserScoreIndex,
  calculateAverageRating,
  calculateTrackRating,
  findSongMeta,
  getConstant,
  getRatingTier,
  getUserScoresForSong,
} from "../lib/rating";
import { SAMPLE_PLAYER_DATA } from "../lib/sampleProfile";
import { getProxyUrl } from "../lib/proxy";
import type { ChartScore, PlayerData, PublicProfileData, SongItem } from "../lib/types";
import SongCard from "./SongCard";
import SongDetailModal from "./SongDetailModal";
import Footer from "./Footer";
import BottomNav from "./BottomNav";

export default function PublicProfileClient({ handle }: { handle: string }) {
  const cleanHandle = handle.trim().toLowerCase();
  const isDemo = cleanHandle === "demo";

  const [profile, setProfile] = useState<PublicProfileData | null>(() => {
    if (!isDemo) return null;
    const all = [...(SAMPLE_PLAYER_DATA.best || []), ...(SAMPLE_PLAYER_DATA.new || [])];
    return {
      uid: "demo",
      handle: "demo",
      isPublic: true,
      name: SAMPLE_PLAYER_DATA.name,
      level: SAMPLE_PLAYER_DATA.level,
      rating: SAMPLE_PLAYER_DATA.rating,
      playCount: SAMPLE_PLAYER_DATA.playCount,
      characterImage: SAMPLE_PLAYER_DATA.characterImage,
      honor: SAMPLE_PLAYER_DATA.honor,
      subHonor: SAMPLE_PLAYER_DATA.subHonor,
      updatedAt: SAMPLE_PLAYER_DATA.updatedAt,
      best: SAMPLE_PLAYER_DATA.best,
      new: SAMPLE_PLAYER_DATA.new,
      totalPlayedCount: SAMPLE_PLAYER_DATA.score?.length || all.length,
      ajCount: all.filter((s) => s.isAllJustice).length,
      fcCount: all.filter((s) => s.isFullCombo || s.isAllJustice).length,
      sssPlusCount: all.filter((s) => s.score >= 1009000).length,
      sssCount: all.filter((s) => s.score >= 1007500).length,
    };
  });
  const [loading, setLoading] = useState(!isDemo);
  const [copied, setCopied] = useState(false);

  const [selectedSongMeta, setSelectedSongMeta] = useState<SongItem | null>(null);
  const [selectedUserScore, setSelectedUserScore] = useState<ChartScore | null>(null);

  const { isDarkMode, toggleDarkMode } = useDarkMode();
  const { version: dbVersion } = useSongDB();

  useEffect(() => {
    if (isDemo) return;
    let cancelled = false;

    const loadProfile = async () => {
      try {
        const snap = await getDoc(doc(db, "publicProfiles", cleanHandle));
        if (!cancelled && snap.exists()) {
          const data = snap.data() as PublicProfileData;
          if (data.isPublic) {
            setProfile(data);
          } else {
            setProfile(null);
          }
        }
      } catch (err) {
        console.error("공개 프로필 로드 실패:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadProfile();
    return () => {
      cancelled = true;
    };
  }, [cleanHandle, isDemo]);

  const sortedBest = useMemo(() => {
    if (!profile?.best) return [];
    return [...profile.best].sort((a, b) => {
      const rtA = calculateTrackRating(getConstant(a) || 0, a.score);
      const rtB = calculateTrackRating(getConstant(b) || 0, b.score);
      return rtB - rtA;
    });
  }, [profile?.best, dbVersion]);

  const sortedNew = useMemo(() => {
    if (!profile?.new) return [];
    return [...profile.new].sort((a, b) => {
      const rtA = calculateTrackRating(getConstant(a) || 0, a.score);
      const rtB = calculateTrackRating(getConstant(b) || 0, b.score);
      return rtB - rtA;
    });
  }, [profile?.new, dbVersion]);

  const bestAvg = useMemo(() => calculateAverageRating(sortedBest), [sortedBest, dbVersion]);
  const newAvg = useMemo(() => calculateAverageRating(sortedNew), [sortedNew, dbVersion]);

  const scoreIndex = useMemo(() => {
    if (!profile) return buildUserScoreIndex(null);
    const pseudoPlayer: PlayerData = {
      name: profile.name,
      level: profile.level,
      rating: profile.rating,
      best: profile.best,
      new: profile.new,
    };
    return buildUserScoreIndex(pseudoPlayer);
  }, [profile, dbVersion]);

  const ratingTier = useMemo(
    () => getRatingTier(profile?.rating || 0),
    [profile?.rating]
  );

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(`https://chunishift.vercel.app/u/${cleanHandle}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // 클립보드 복사 실패 시 무시
    }
  };

  const renderSongCard = (song: ChartScore, index: number, keyPrefix: string) => {
    const constant = getConstant(song);
    const trackRating = constant ? calculateTrackRating(constant, song.score) : 0;
    const songMeta = findSongMeta(song);

    return (
      <SongCard
        key={`${keyPrefix}-${song.title}-${song.difficulty}-${index}`}
        song={song}
        constant={constant}
        trackRating={trackRating}
        songId={songMeta?.img || null}
        index={index}
        onClick={() => {
          const meta = songMeta || {
            idx: song.idx || 0,
            id: song.title,
            title: song.title,
            artist: "Unknown",
            genre: "ORIGINAL",
            charts: {},
          };
          setSelectedSongMeta(meta);
          setSelectedUserScore(song);
        }}
      />
    );
  };

  return (
    <div className="min-h-screen font-sans text-zinc-900 dark:text-zinc-100 transition-colors duration-300 flex flex-col pb-20 sm:pb-0">
      <header className="sticky top-0 z-40 backdrop-blur-md bg-white/75 dark:bg-zinc-950/75 border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="max-w-6xl mx-auto px-4 h-16 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="text-lg font-black tracking-tighter bg-linear-to-r from-sky-500 via-indigo-500 to-purple-500 bg-clip-text text-transparent"
            >
              CHUNITHM SHIFT
            </Link>
            <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 font-black border border-indigo-200 dark:border-indigo-800/60">
              @{cleanHandle}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/songs"
              className="px-3 py-1.5 text-xs font-bold text-zinc-700 dark:text-zinc-200 hover:text-sky-500 transition hidden md:inline-flex"
            >
              상수표
            </Link>
            <Link
              href="/"
              className="px-3 py-1.5 text-xs font-black text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800/60 rounded-lg"
            >
              내 기록 연동하기
            </Link>
            <button
              onClick={toggleDarkMode}
              className="p-2 text-sm rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 cursor-pointer"
              aria-label="테마 전환"
            >
              {isDarkMode ? "☀️" : "🌙"}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl w-full mx-auto px-4 py-6 sm:py-8">
        {loading ? (
          <div className="flex flex-col items-center justify-center h-[50vh]">
            <div className="w-10 h-10 border-3 border-sky-500 border-t-transparent rounded-full animate-spin mb-4" />
            <p className="text-zinc-500 font-bold text-sm">공개 프로필을 불러오는 중입니다...</p>
          </div>
        ) : !profile ? (
          <div className="text-center py-20 bg-white/80 dark:bg-zinc-900/80 rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 p-8 max-w-lg mx-auto">
            <div className="text-4xl mb-3" aria-hidden="true">🔒</div>
            <h1 className="text-xl font-black mb-2">프로필을 찾을 수 없습니다</h1>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 mb-6 leading-relaxed">
              존재하지 않는 핸들이거나 소유자가 프로필을 비공개로 설정했습니다.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <Link
                href="/u/demo"
                className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-black transition"
              >
                샘플 프로필 보기 (/u/demo)
              </Link>
              <Link
                href="/"
                className="px-4 py-2.5 rounded-xl bg-zinc-200 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-bold transition"
              >
                홈으로 이동
              </Link>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {isDemo && (
              <div className="p-3.5 rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <span className="font-bold text-sky-700 dark:text-sky-300">
                  👀 공개 프로필 예시 화면(@demo)입니다. 로그인 후 본인만의 <code>/u/핸들</code> 페이지를 만들 수 있습니다.
                </span>
                <Link
                  href="/"
                  className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-black text-center shrink-0"
                >
                  내 프로필 만들기 →
                </Link>
              </div>
            )}

            {/* 플레이어 배너 */}
            <div className="relative overflow-hidden rounded-2xl bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md border border-zinc-200/90 dark:border-zinc-800/90 p-5 sm:p-7 shadow-lg">
              <div className="absolute top-0 inset-x-0 h-1 bg-linear-to-r from-sky-400 via-indigo-500 to-amber-400" />
              <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
                <div className="flex items-center gap-4 sm:gap-6 min-w-0">
                  <div className="relative w-20 h-20 sm:w-24 sm:h-24 shrink-0 rounded-2xl overflow-hidden bg-zinc-100 dark:bg-zinc-800 border-2 border-zinc-200 dark:border-zinc-700/80 shadow-md">
                    {profile.characterImage ? (
                      <img
                        src={getProxyUrl(profile.characterImage)}
                        crossOrigin="anonymous"
                        alt={`${profile.name} 캐릭터`}
                        width={96}
                        height={96}
                        className="w-full h-full object-cover scale-110"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-3xl" aria-hidden="true">👤</div>
                    )}
                  </div>

                  <div className="flex flex-col min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap mb-1.5">
                      {profile.honor && (
                        <span className="px-2.5 py-0.5 rounded-md text-[11px] font-black bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-300/80 dark:border-amber-700/60">
                          {profile.honor}
                        </span>
                      )}
                      {profile.subHonor && (
                        <span className="text-[10px] font-semibold text-zinc-500 dark:text-zinc-400">
                          {profile.subHonor}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 mb-2">
                      <h1 className="text-2xl sm:text-3xl font-black tracking-wider text-zinc-900 dark:text-white truncate">
                        {profile.name}
                      </h1>
                    </div>

                    <div className="flex items-center gap-2 sm:gap-3 flex-wrap text-xs text-zinc-600 dark:text-zinc-300">
                      <span className="font-bold">Lv. {profile.level}</span>
                      <span>•</span>
                      <span>Play {profile.playCount ?? "-"}회</span>
                      <span>•</span>
                      <span>AJ {profile.ajCount ?? 0}</span>
                      <span>•</span>
                      <span>SSS+ {profile.sssPlusCount ?? 0}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 w-full lg:w-auto justify-between lg:justify-end">
                  <button
                    onClick={handleCopyShareLink}
                    className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 text-xs font-black cursor-pointer transition"
                  >
                    {copied ? "✓ 링크 복사됨" : "🔗 프로필 링크 복사"}
                  </button>

                  <div className="text-right bg-zinc-50 dark:bg-zinc-950/70 px-6 py-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800">
                    <div className="flex items-center justify-end gap-1.5 mb-0.5">
                      <span className="text-[10px] font-black text-zinc-500 tracking-widest">MAX RATING</span>
                      <span className={`text-[9px] font-black px-1.5 py-0.2 rounded ${ratingTier.badgeClass}`}>
                        {ratingTier.tierName}
                      </span>
                    </div>
                    <div className={`text-3xl sm:text-4xl font-black tracking-tighter ${ratingTier.textClass}`}>
                      {profile.rating.toFixed(2)}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* BEST 30 */}
            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base sm:text-lg font-black flex items-center gap-2">
                  <span className="w-2 h-5 bg-amber-500 rounded-full" />
                  <span>BEST 30</span>
                  <span className="text-xs font-bold text-zinc-500">({sortedBest.length})</span>
                </h2>
                <span className="text-[11px] font-black px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                  평균 RT {bestAvg.toFixed(2)}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3">
                {sortedBest.map((song, idx) => renderSongCard(song, idx, "pub-best"))}
              </div>
            </section>

            {/* NEW 20 */}
            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base sm:text-lg font-black flex items-center gap-2">
                  <span className="w-2 h-5 bg-sky-500 rounded-full" />
                  <span>NEW 20</span>
                  <span className="text-xs font-bold text-zinc-500">({sortedNew.length})</span>
                </h2>
                <span className="text-[11px] font-black px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
                  평균 RT {newAvg.toFixed(2)}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3">
                {sortedNew.map((song, idx) => renderSongCard(song, idx, "pub-new"))}
              </div>
            </section>
          </div>
        )}
      </main>

      <SongDetailModal
        isOpen={!!selectedSongMeta}
        onClose={() => {
          setSelectedSongMeta(null);
          setSelectedUserScore(null);
        }}
        song={selectedSongMeta}
        userScore={selectedUserScore}
        userScores={selectedSongMeta ? getUserScoresForSong(scoreIndex, selectedSongMeta) : undefined}
        hasSyncedData={!!profile}
        initialDiff={selectedUserScore?.difficulty}
      />

      <Footer />
      <BottomNav />
    </div>
  );
}
