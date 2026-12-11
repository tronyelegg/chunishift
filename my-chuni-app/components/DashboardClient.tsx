"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import Link from "next/link";
import {
  GoogleAuthProvider,
  signInWithRedirect,
  getRedirectResult,
  User,
  onAuthStateChanged,
  signOut,
} from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";

import { auth, db } from "../firebase";
import SongCard from "./SongCard";
import { useDarkMode } from "../hooks/useDarkMode";
import { useSongDB } from "../hooks/useSongDB";
import {
  getConstant,
  calculateTrackRating,
  calculateAverageRating,
  findSongMeta,
  getRatingTier,
  buildUserScoreIndex,
  getUserScoresForSong,
} from "../lib/rating";
import { matchSongSearch } from "../lib/koreanSearch";
import { SAMPLE_PLAYER_DATA } from "../lib/sampleProfile";
import { CHANGELOG_ITEMS } from "../lib/changelog";
import { buildPublicProfilePayload } from "../lib/publicProfile";
import type { PlayerData, ChartScore, SongItem, Difficulty } from "../lib/types";
import PrivacyPolicyModal from "./PrivacyPolicyModal";
import PublicProfileModal from "./PublicProfileModal";
import RatingTargetPanel from "./RatingTargetPanel";
import SongDetailModal from "./SongDetailModal";
import Footer from "./Footer";
import BottomNav from "./BottomNav";

// 북마크릿 코드
const BOOKMARKLET_CODE = `javascript:(function(){const s=document.createElement('script');s.src='https://chunishift.vercel.app/chunimain.js?t='+Date.now();document.body.appendChild(s);})();`;

type TabType = "all" | "best" | "new" | "records";
type SortType = "rating" | "score" | "constant";
type DiffFilterType = "ALL" | Difficulty;

export default function DashboardClient() {
  const [user, setUser] = useState<User | null>(null);
  const [playerData, setPlayerData] = useState<PlayerData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isSampleMode, setIsSampleMode] = useState<boolean>(false);
  const [showBookmarkletModal, setShowBookmarkletModal] = useState<boolean>(false);
  const [showTermsModal, setShowTermsModal] = useState<boolean>(false);
  const [showPublicModal, setShowPublicModal] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  // 악곡 상세 모달 상태 (SDVX.in / YouTube 연동)
  const [selectedSongMeta, setSelectedSongMeta] = useState<SongItem | null>(null);
  const [selectedUserScore, setSelectedUserScore] = useState<ChartScore | null>(null);

  // 탭, 검색, 필터 및 정렬 상태
  const [activeTab, setActiveTab] = useState<TabType>("all");
  const [sortBy, setSortBy] = useState<SortType>("rating");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [diffFilter, setDiffFilter] = useState<DiffFilterType>("ALL");
  const [pageLimit, setPageLimit] = useState<number>(60);

  const { isDarkMode, toggleDarkMode } = useDarkMode();
  const { version: dbVersion, meta: dbMeta } = useSongDB();

  // ?sample=1 파라미터 지원 (SSR HTML 차단 없이 클라이언트 마운트 시 확인)
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("sample") === "1") {
        setIsSampleMode(true);
      }
    }
  }, []);

  // 로그인 상태 및 리다이렉트 결과 확인
  useEffect(() => {
    const checkRedirect = async () => {
      try {
        const result = await getRedirectResult(auth);
        if (result?.user) {
          setUser(result.user);
        }
      } catch (error) {
        console.error("리다이렉트 로그인 에러:", error);
      }
    };
    checkRedirect();

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        setIsSampleMode(false);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Firestore에서 사용자 기록 로드
  useEffect(() => {
    const fetchUserData = async () => {
      if (!user) return;
      try {
        const docSnap = await getDoc(doc(db, "users", user.uid));
        if (docSnap.exists()) {
          const data = docSnap.data() as PlayerData;
          setPlayerData(data);
          if (data.termsAgreed !== true) {
            setShowTermsModal(true);
          }
        } else {
          setShowTermsModal(true);
        }
      } catch (error) {
        console.error("데이터 로드 에러:", error);
      }
    };
    fetchUserData();
  }, [user]);

  // 츄니즘넷 북마크릿 연동 (postMessage)
  useEffect(() => {
    const allowedOrigins = [
      "https://chunithm-net-eng.com",
      "https://new.chunithm-net.com",
    ];

    const receiveMessage = async (event: MessageEvent) => {
      if (!allowedOrigins.includes(event.origin)) return;

      try {
        const parsedData =
          typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        if (parsedData && parsedData.appVersion) {
          setPlayerData((prev) => ({
            ...(prev || {}),
            ...parsedData,
            publicHandle: prev?.publicHandle,
            isProfilePublic: prev?.isProfilePublic,
            termsAgreed: prev?.termsAgreed,
          }));
          if (user) {
            await setDoc(doc(db, "users", user.uid), parsedData, { merge: true });
            // 공개 프로필이 켜져 있는 경우 공개 스냅샷도 함께 최신화
            const userSnap = await getDoc(doc(db, "users", user.uid));
            const latestUser = userSnap.exists()
              ? (userSnap.data() as PlayerData)
              : null;
            if (latestUser?.isProfilePublic && latestUser.publicHandle) {
              const idx = buildUserScoreIndex(latestUser);
              const pubPayload = buildPublicProfilePayload(
                user.uid,
                latestUser.publicHandle,
                true,
                latestUser,
                idx.allPlayed
              );
              await setDoc(
                doc(db, "publicProfiles", latestUser.publicHandle),
                pubPayload
              );
            }
          }
        }
      } catch (e) {
        console.error("postMessage 파싱 실패:", e);
      }
    };

    window.addEventListener("message", receiveMessage);

    if (window.opener) {
      window.opener.postMessage("ready", "*");
      setTimeout(() => {
        window.opener?.postMessage("ready", "*");
      }, 300);
      setTimeout(() => {
        window.opener?.postMessage("ready", "*");
      }, 800);
    }

    return () => window.removeEventListener("message", receiveMessage);
  }, [user]);

  // ESC 키로 북마크릿 모달 닫기
  useEffect(() => {
    if (!showBookmarkletModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowBookmarkletModal(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showBookmarkletModal]);

  // 샘플 모드 시 데모 데이터 활성화
  const activePlayerData = useMemo(() => {
    if (user) return playerData;
    if (isSampleMode) return SAMPLE_PLAYER_DATA;
    return null;
  }, [user, playerData, isSampleMode]);

  // 전체 플레이 기록 인덱스 (playerData.score + best + new)
  const scoreIndex = useMemo(
    () => buildUserScoreIndex(activePlayerData),
    [activePlayerData, dbVersion]
  );

  // 전체 평균 레이팅
  const calculatedTotalRating = useMemo(() => {
    if (!activePlayerData) return 0;
    const allRecent = [
      ...(activePlayerData.best || []),
      ...(activePlayerData.new || []),
    ];
    return calculateAverageRating(allRecent);
  }, [activePlayerData, dbVersion]);

  const filterAndSortList = useCallback(
    (source: ChartScore[]): ChartScore[] => {
      let list = [...source];

      if (diffFilter !== "ALL") {
        list = list.filter((s) => s.difficulty === diffFilter);
      }

      if (searchQuery.trim() !== "") {
        list = list.filter((s) => {
          const meta = findSongMeta(s);
          return matchSongSearch(meta || { title: s.title, artist: "" }, searchQuery);
        });
      }

      return list.sort((a, b) => {
        const constA = getConstant(a) || 0;
        const constB = getConstant(b) || 0;
        const ratingA = calculateTrackRating(constA, a.score);
        const ratingB = calculateTrackRating(constB, b.score);

        if (sortBy === "rating") {
          return ratingB - ratingA;
        } else if (sortBy === "score") {
          return b.score - a.score;
        } else {
          return constB - constA;
        }
      });
    },
    [diffFilter, searchQuery, sortBy, dbVersion]
  );

  const filteredBestSongs = useMemo(
    () => (activePlayerData ? filterAndSortList(activePlayerData.best || []) : []),
    [activePlayerData, filterAndSortList]
  );

  const filteredNewSongs = useMemo(
    () => (activePlayerData ? filterAndSortList(activePlayerData.new || []) : []),
    [activePlayerData, filterAndSortList]
  );

  const bestAvgRating = useMemo(
    () => calculateAverageRating(filteredBestSongs),
    [filteredBestSongs, dbVersion]
  );

  const newAvgRating = useMemo(
    () => calculateAverageRating(filteredNewSongs),
    [filteredNewSongs, dbVersion]
  );

  // 탭, 검색 및 정렬에 따른 표시 곡 리스트
  const displayedSongs = useMemo(() => {
    if (!activePlayerData) return [];

    if (activeTab === "all") {
      return [...filteredBestSongs, ...filteredNewSongs];
    }
    if (activeTab === "best") {
      return filteredBestSongs;
    }
    if (activeTab === "new") {
      return filteredNewSongs;
    }
    return filterAndSortList(scoreIndex.allPlayed);
  }, [
    activePlayerData,
    activeTab,
    filteredBestSongs,
    filteredNewSongs,
    filterAndSortList,
    scoreIndex,
  ]);

  // 현재 탭에서 검색 결과가 없을 때 전체 기록 내 매칭 수 안내
  const matchingInAllRecords = useMemo(() => {
    if (!activePlayerData || activeTab === "records" || searchQuery.trim() === "")
      return 0;
    return scoreIndex.allPlayed.filter((s) => {
      if (diffFilter !== "ALL" && s.difficulty !== diffFilter) return false;
      const meta = findSongMeta(s);
      return matchSongSearch(meta || { title: s.title, artist: "" }, searchQuery);
    }).length;
  }, [activePlayerData, activeTab, searchQuery, diffFilter, scoreIndex, dbVersion]);

  useEffect(() => {
    setPageLimit(60);
  }, [activeTab, searchQuery, diffFilter, sortBy]);

  const visibleSongs = useMemo(() => {
    return displayedSongs.slice(0, pageLimit);
  }, [displayedSongs, pageLimit]);

  // 현재 탭의 통계 요약 (평균 상수, AJ/FC 카운트 등)
  const tabStats = useMemo(() => {
    if (displayedSongs.length === 0) return null;
    let totalScore = 0;
    let totalConst = 0;
    let constCount = 0;
    let ajCount = 0;
    let fcCount = 0;

    for (const song of displayedSongs) {
      totalScore += song.score;
      const c = getConstant(song);
      if (c) {
        totalConst += c;
        constCount++;
      }
      if (song.isAllJustice) ajCount++;
      if (song.isFullCombo) fcCount++;
    }

    return {
      avgScore: Math.round(totalScore / displayedSongs.length),
      avgConst: constCount > 0 ? (totalConst / constCount).toFixed(2) : "-",
      ajCount,
      fcCount,
      totalCount: displayedSongs.length,
    };
  }, [displayedSongs, dbVersion]);

  const ratingTier = useMemo(() => {
    return getRatingTier(activePlayerData?.rating || 0);
  }, [activePlayerData?.rating]);

  const handleLogin = async () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    try {
      await signInWithRedirect(auth, provider);
    } catch (error) {
      console.error("로그인 시작 에러:", error);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setPlayerData(null);
      alert("로그아웃 되었습니다.");
    } catch (error) {
      console.error("로그아웃 에러:", error);
    }
  };

  const handleCopyBookmarklet = async () => {
    try {
      await navigator.clipboard.writeText(BOOKMARKLET_CODE);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("클립보드 복사 실패:", err);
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

  const dbDateStr = dbMeta.generatedAt
    ? dbMeta.generatedAt.substring(0, 10)
    : "2026-12-06";

  return (
    <div className="min-h-screen font-sans text-zinc-900 dark:text-zinc-100 transition-colors duration-300 flex flex-col pb-20 sm:pb-0">
      {/* 상단 Sticky Glassmorphism 네비게이션 바 */}
      <header className="sticky top-0 z-40 backdrop-blur-md bg-white/75 dark:bg-zinc-950/75 border-b border-zinc-200/80 dark:border-zinc-800/80 transition-colors">
        <div className="max-w-6xl mx-auto px-4 h-16 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div
              aria-hidden="true"
              className="w-8 h-8 rounded-lg bg-linear-to-br from-sky-400 to-indigo-600 flex items-center justify-center text-white font-black text-sm shadow-md shadow-sky-500/20"
            >
              CS
            </div>
            <Link href="/" className="flex items-baseline gap-2">
              <span className="text-lg font-black tracking-tighter bg-linear-to-r from-sky-500 via-indigo-500 to-purple-500 bg-clip-text text-transparent">
                CHUNITHM SHIFT
              </span>
              <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 hidden sm:inline">
                SCORE TRACKER
              </span>
            </Link>
          </div>

          <div className="flex gap-2 sm:gap-3 items-center">
            <button
              onClick={() => setShowBookmarkletModal(true)}
              className="px-3 py-1.5 text-xs sm:text-sm font-bold text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 dark:hover:bg-sky-900/50 border border-sky-200 dark:border-sky-800/60 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <span aria-hidden="true">🔖</span>
              <span>북마크릿</span>
            </button>

            <Link
              href="/songs"
              className="px-3 py-1.5 text-xs sm:text-sm font-bold text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800/80 hover:bg-zinc-200 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 rounded-lg transition-colors hidden md:flex items-center gap-1.5"
            >
              <span aria-hidden="true">🎵</span>
              <span>상수표</span>
            </Link>

            <Link
              href="/stats"
              className="px-3 py-1.5 text-xs sm:text-sm font-bold text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800/80 hover:bg-zinc-200 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 rounded-lg transition-colors hidden md:flex items-center gap-1.5"
            >
              <span aria-hidden="true">📊</span>
              <span>통계</span>
            </Link>

            <Link
              href="/level-distribution"
              className="px-3 py-1.5 text-xs sm:text-sm font-bold text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800/80 hover:bg-zinc-200 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 rounded-lg transition-colors hidden md:flex items-center gap-1.5"
            >
              <span aria-hidden="true">📈</span>
              <span>분포</span>
            </Link>

            <Link
              href="/export"
              className="px-3 py-1.5 text-xs sm:text-sm font-bold text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800/80 hover:bg-zinc-200 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 rounded-lg transition-colors hidden md:flex items-center gap-1.5"
            >
              <span aria-hidden="true">📸</span>
              <span>사진관</span>
            </Link>

            <button
              onClick={toggleDarkMode}
              className="p-2 text-sm rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 transition-colors cursor-pointer"
              aria-label="테마 전환"
            >
              <span aria-hidden="true">{isDarkMode ? "☀️" : "🌙"}</span>
            </button>

            {user && (
              <button
                onClick={handleLogout}
                className="px-3 py-1.5 text-xs sm:text-sm font-bold text-red-500 hover:text-red-600 transition-colors cursor-pointer"
              >
                로그아웃
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl w-full mx-auto px-4 py-6 sm:py-8">
        {!user && !isSampleMode ? (
          /* 비로그인 랜딩 & 온보딩 뷰 (SSR 즉시 렌더링) */
          <div className="flex flex-col gap-8 sm:gap-10">
            {/* Hero Section */}
            <section className="relative overflow-hidden rounded-3xl bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md border border-zinc-200/90 dark:border-zinc-800/90 p-6 sm:p-10 shadow-xl">
              <div className="absolute top-0 inset-x-0 h-1.5 bg-linear-to-r from-sky-400 via-indigo-500 to-amber-400" />
              <div className="max-w-3xl mx-auto text-center">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800/60 text-xs font-black text-sky-700 dark:text-sky-300 mb-4">
                  <span aria-hidden="true">🎮</span>
                  <span>CHUNITHM {dbMeta.gameVersion || "Mate"} · {dbMeta.songCount.toLocaleString()}곡 최신 상수 지원</span>
                </div>

                <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-zinc-900 dark:text-white mb-3 leading-tight">
                  CHUNITHM 레이팅 분석기 &amp; 보면 상수표
                </h1>
                <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-300 mb-6 leading-relaxed">
                  CHUNITHM-NET 플레이 기록을 한 번에 동기화해{" "}
                  <strong>Best 30 / New 20 레이팅 분석</strong>,{" "}
                  <strong>레이팅 상승 추천 곡</strong>,{" "}
                  <strong>고화질 이미지 저장</strong>과 <strong>공개 프로필 링크</strong>를 만들어 보세요.
                </p>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 mb-4">
                  <button
                    onClick={handleLogin}
                    className="py-3.5 px-6 bg-linear-to-r from-sky-500 to-indigo-600 hover:from-sky-600 hover:to-indigo-700 text-white font-black rounded-xl shadow-lg shadow-indigo-500/25 transition-all hover:scale-[1.02] cursor-pointer flex items-center justify-center gap-2 text-sm"
                  >
                    <span>Google 계정으로 시작하기</span>
                    {loading && (
                      <span className="text-[10px] font-bold opacity-80">(상태 확인 중)</span>
                    )}
                  </button>

                  <button
                    onClick={() => setIsSampleMode(true)}
                    className="py-3.5 px-5 bg-amber-500 hover:bg-amber-600 text-zinc-950 font-black rounded-xl shadow-md transition-all hover:scale-[1.02] cursor-pointer flex items-center justify-center gap-2 text-sm"
                  >
                    <span aria-hidden="true">👀</span>
                    <span>샘플 프로필 미리보기</span>
                  </button>

                  <Link
                    href="/songs"
                    className="py-3.5 px-5 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 font-black rounded-xl border border-zinc-200 dark:border-zinc-700 transition flex items-center justify-center gap-2 text-sm"
                  >
                    <span aria-hidden="true">🎵</span>
                    <span>로그인 없이 상수표 보기</span>
                  </Link>
                </div>

                <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 flex items-center justify-center gap-1.5">
                  <span aria-hidden="true">🔒</span>
                  <span>
                    SEGA ID와 비밀번호는 서버로 전송·저장되지 않으며, 북마크릿은 브라우저 내부에서만 동작합니다.
                  </span>
                </p>
              </div>
            </section>

            {/* 3단계 기록 갱신 방법 */}
            <section>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-lg sm:text-xl font-black text-zinc-900 dark:text-white flex items-center gap-2">
                    <span aria-hidden="true">🔖</span>
                    <span>기록 갱신 방법 (3단계 요약)</span>
                  </h2>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                    별도 앱 설치나 비밀번호 입력 없이, 브라우저 북마크릿으로 안전하게 기록을 불러옵니다.
                  </p>
                </div>
                <button
                  onClick={handleCopyBookmarklet}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-black shadow-sm transition cursor-pointer self-start sm:self-auto"
                >
                  {copied ? "✅ 북마크릿 코드 복사 완료!" : "📋 북마크릿 코드 바로 복사"}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-5 rounded-2xl bg-white/85 dark:bg-zinc-900/85 border border-zinc-200/90 dark:border-zinc-800/90 shadow-xs">
                  <div className="text-xs font-black text-sky-600 dark:text-sky-400 mb-1.5">STEP 01</div>
                  <h3 className="text-sm font-black text-zinc-900 dark:text-white mb-1.5">
                    북마크릿 복사 및 등록
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed mb-3">
                    위 버튼으로 코드를 복사한 뒤 브라우저 북마크바의 아무 페이지 [수정]을 눌러 URL에 붙여넣으세요.
                  </p>
                  <button
                    onClick={() => setShowBookmarkletModal(true)}
                    className="text-xs font-black text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    상세 등록 가이드 열기 →
                  </button>
                </div>

                <div className="p-5 rounded-2xl bg-white/85 dark:bg-zinc-900/85 border border-zinc-200/90 dark:border-zinc-800/90 shadow-xs">
                  <div className="text-xs font-black text-indigo-600 dark:text-indigo-400 mb-1.5">STEP 02</div>
                  <h3 className="text-sm font-black text-zinc-900 dark:text-white mb-1.5">
                    CHUNITHM-NET에서 실행
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    CHUNITHM-NET(해외/일본판 모두 지원)에 로그인한 화면에서 등록한 북마크를 클릭하면 BEST 30·NEW 20과 전 난이도 기록이 자동 수집됩니다.
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-white/85 dark:bg-zinc-900/85 border border-zinc-200/90 dark:border-zinc-800/90 shadow-xs">
                  <div className="text-xs font-black text-emerald-600 dark:text-emerald-400 mb-1.5">STEP 03</div>
                  <h3 className="text-sm font-black text-zinc-900 dark:text-white mb-1.5">
                    레이팅 분석 · 사진관 · 링크 공유
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    수집 완료 후 [CHUNITHM SHIFT 열기]를 누르면 자동 저장되며, 레이팅 추천 곡 확인·PNG 이미지 저장·<code>/u/핸들</code> 공유가 가능합니다.
                  </p>
                </div>
              </div>
            </section>

            {/* 주요 기능 바로가기 */}
            <section>
              <h2 className="text-lg sm:text-xl font-black text-zinc-900 dark:text-white mb-4 flex items-center gap-2">
                <span aria-hidden="true">✨</span>
                <span>로그인 없이 바로 둘러보기</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <Link
                  href="/songs"
                  className="p-5 rounded-2xl bg-white/85 dark:bg-zinc-900/85 border border-zinc-200/90 dark:border-zinc-800/90 hover:border-sky-500 transition shadow-xs group"
                >
                  <div className="text-2xl mb-2" aria-hidden="true">🎵</div>
                  <h3 className="text-sm font-black text-zinc-900 dark:text-white group-hover:text-sky-500 transition">
                    악곡 상수표 ({dbMeta.songCount.toLocaleString()}곡)
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 leading-relaxed">
                    신곡(NEW)·버전별 상수와 나무위키 한글 음차/작곡가 별칭 검색
                  </p>
                </Link>

                <Link
                  href="/level-distribution"
                  className="p-5 rounded-2xl bg-white/85 dark:bg-zinc-900/85 border border-zinc-200/90 dark:border-zinc-800/90 hover:border-emerald-500 transition shadow-xs group"
                >
                  <div className="text-2xl mb-2" aria-hidden="true">📈</div>
                  <h3 className="text-sm font-black text-zinc-900 dark:text-white group-hover:text-emerald-500 transition">
                    레벨별 달성률 분포
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 leading-relaxed">
                    Lv.11~15+ 세부 상수 일람과 랭크·AJ 달성 현황
                  </p>
                </Link>

                <Link
                  href="/stats"
                  className="p-5 rounded-2xl bg-white/85 dark:bg-zinc-900/85 border border-zinc-200/90 dark:border-zinc-800/90 hover:border-indigo-500 transition shadow-xs group"
                >
                  <div className="text-2xl mb-2" aria-hidden="true">🏆</div>
                  <h3 className="text-sm font-black text-zinc-900 dark:text-white group-hover:text-indigo-500 transition">
                    버전별 플레이트 &amp; 통계
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 leading-relaxed">
                    클리어 램프 현황 및 버전별 FC/SSS/AJ 진행도
                  </p>
                </Link>

                <Link
                  href="/u/demo"
                  className="p-5 rounded-2xl bg-white/85 dark:bg-zinc-900/85 border border-zinc-200/90 dark:border-zinc-800/90 hover:border-amber-500 transition shadow-xs group"
                >
                  <div className="text-2xl mb-2" aria-hidden="true">🔗</div>
                  <h3 className="text-sm font-black text-zinc-900 dark:text-white group-hover:text-amber-500 transition">
                    공개 프로필 예시 (/u/demo)
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 leading-relaxed">
                    커스텀 핸들 URL로 공유할 수 있는 레이팅 프로필 화면
                  </p>
                </Link>
              </div>
            </section>

            {/* 업데이트 소식 & DB 상태 */}
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 p-5 sm:p-6 rounded-2xl bg-white/85 dark:bg-zinc-900/85 border border-zinc-200/90 dark:border-zinc-800/90 shadow-xs">
                <h2 className="text-base font-black text-zinc-900 dark:text-white mb-4 flex items-center gap-2">
                  <span aria-hidden="true">📢</span>
                  <span>@chunishift 업데이트 소식</span>
                </h2>
                <ul className="space-y-3">
                  {CHANGELOG_ITEMS.map((item) => (
                    <li
                      key={item.version}
                      className="flex flex-col sm:flex-row sm:items-start gap-2 pb-3 border-b last:border-b-0 border-zinc-200/60 dark:border-zinc-800/60 last:pb-0 text-xs"
                    >
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-zinc-500 dark:text-zinc-400">
                          {item.date}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-sky-500/10 text-sky-700 dark:text-sky-300 font-black">
                          #{item.tag}
                        </span>
                      </div>
                      <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">
                        {item.summary}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="p-5 sm:p-6 rounded-2xl bg-white/85 dark:bg-zinc-900/85 border border-zinc-200/90 dark:border-zinc-800/90 shadow-xs flex flex-col justify-between">
                <div>
                  <h2 className="text-base font-black text-zinc-900 dark:text-white mb-3 flex items-center gap-2">
                    <span aria-hidden="true">🗄️</span>
                    <span>악곡 DB 동기화 현황</span>
                  </h2>
                  <div className="space-y-2 text-xs text-zinc-700 dark:text-zinc-300">
                    <div className="flex justify-between p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/60 dark:border-zinc-800/60">
                      <span className="text-zinc-500 dark:text-zinc-400">지원 버전</span>
                      <strong className="font-black">CHUNITHM {dbMeta.gameVersion || "Mate"}</strong>
                    </div>
                    <div className="flex justify-between p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/60 dark:border-zinc-800/60">
                      <span className="text-zinc-500 dark:text-zinc-400">수록 악곡 수</span>
                      <strong className="font-black text-sky-600 dark:text-sky-400">
                        {dbMeta.songCount.toLocaleString()}곡
                      </strong>
                    </div>
                    <div className="flex justify-between p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/60 dark:border-zinc-800/60">
                      <span className="text-zinc-500 dark:text-zinc-400">DB 기준일</span>
                      <strong className="font-mono">{dbDateStr}</strong>
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-4 leading-relaxed">
                  ChuniMaru API와 매일 자동 동기화되며, 웹 방문 시 최신 신곡 상수도 실시간으로 반영됩니다.
                </p>
              </div>
            </section>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {/* 샘플 프로필 미리보기 배너 */}
            {!user && isSampleMode && (
              <div className="p-3.5 sm:p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/80 dark:border-amber-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs sm:text-sm font-bold text-amber-900 dark:text-amber-200">
                  <span aria-hidden="true">👀 </span>
                  <strong>샘플 프로필(SHIFT★DEMO)</strong> 미리보기 화면입니다. 실제 기록을 연동하려면 Google 로그인을 진행해 주세요.
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={handleLogin}
                    className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-black transition cursor-pointer"
                  >
                    Google 로그인
                  </button>
                  <button
                    onClick={() => setIsSampleMode(false)}
                    className="px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 text-xs font-bold transition cursor-pointer"
                  >
                    랜딩으로 돌아가기
                  </button>
                </div>
              </div>
            )}

            {/* 플레이어 프로필 네임플레이트 (maishift 아케이드 배너 스타일) */}
            <div className="relative overflow-hidden rounded-2xl bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md border border-zinc-200/90 dark:border-zinc-800/90 p-5 sm:p-7 shadow-lg shadow-zinc-900/5">
              {/* 상단 네온 스트라이프 라인 */}
              <div className="absolute top-0 inset-x-0 h-1 bg-linear-to-r from-sky-400 via-indigo-500 to-amber-400" />

              <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
                {/* 좌측: 아바타 + 칭호 + 닉네임 + 플레이 정보 */}
                <div className="flex items-center gap-4 sm:gap-6 min-w-0">
                  <div className="relative w-20 h-20 sm:w-24 sm:h-24 shrink-0 rounded-2xl overflow-hidden bg-zinc-100 dark:bg-zinc-800 border-2 border-zinc-200 dark:border-zinc-700/80 shadow-md">
                    {activePlayerData?.characterImage ? (
                      <img
                        src={activePlayerData.characterImage}
                        alt={`${activePlayerData.name || "플레이어"} 캐릭터`}
                        width={96}
                        height={96}
                        className="w-full h-full object-cover scale-110"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-3xl" aria-hidden="true">👤</div>
                    )}
                  </div>

                  <div className="flex flex-col min-w-0">
                    {/* 칭호 배너 (Honor) */}
                    <div className="flex items-center gap-1.5 flex-wrap mb-1.5">
                      {activePlayerData?.honor ? (
                        <div className="px-2.5 py-0.5 rounded-md text-[11px] font-black tracking-tight bg-linear-to-r from-amber-50 to-yellow-100 dark:from-amber-950/40 dark:to-yellow-900/40 text-amber-700 dark:text-amber-300 border border-amber-300/80 dark:border-amber-700/60 shadow-xs truncate max-w-xs">
                          {activePlayerData.honor}
                        </div>
                      ) : null}
                      {activePlayerData?.subHonor ? (
                        <span className="text-[10px] font-semibold text-zinc-500 dark:text-zinc-400 truncate max-w-[200px]">
                          {activePlayerData.subHonor}
                        </span>
                      ) : null}
                    </div>

                    {/* 플레이어 닉네임 + 클래스 엠블럼 */}
                    <div className="flex items-center gap-3 mb-2.5">
                      <h1 className="text-2xl sm:text-3xl font-black tracking-wider text-zinc-900 dark:text-white truncate">
                        {activePlayerData?.name || "PLAYER"}
                      </h1>
                      {activePlayerData?.classEmblem && (
                        <img
                          src={activePlayerData.classEmblem}
                          alt="클래스 엠블럼"
                          className="h-7 sm:h-8 object-contain drop-shadow-md"
                        />
                      )}
                    </div>

                    {/* 플레이 통계 뱃지 + 공유 버튼 */}
                    <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap text-xs">
                      <span className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold border border-zinc-200 dark:border-zinc-700/60">
                        Lv. {activePlayerData?.level ?? "?"}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold border border-zinc-200 dark:border-zinc-700/60">
                        PLAY: {activePlayerData?.playCount || 0}{" "}
                        <span className="text-zinc-500 dark:text-zinc-400 font-normal">
                          ({activePlayerData?.currentPlayCount || 0})
                        </span>
                      </span>
                      <span className="text-zinc-500 dark:text-zinc-400 text-[11px] font-medium hidden sm:inline">
                        최근: {activePlayerData?.lastPlayed ? activePlayerData.lastPlayed.split("T")[0] : "-"}
                      </span>

                      {user && playerData && (
                        <button
                          onClick={() => setShowPublicModal(true)}
                          className="px-2.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 font-black transition cursor-pointer flex items-center gap-1"
                        >
                          <span aria-hidden="true">🔗</span>
                          <span>
                            {playerData.isProfilePublic && playerData.publicHandle
                              ? `/u/${playerData.publicHandle}`
                              : "프로필 공유 설정"}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* 우측: 대형 레이팅 박스 */}
                <div className="flex items-center gap-4 sm:gap-6 bg-zinc-50/90 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800/80 px-5 sm:px-7 py-4 rounded-xl shadow-inner w-full lg:w-auto justify-around lg:justify-end">
                  <div className="text-center">
                    <div className="flex items-center justify-center gap-1.5 mb-1">
                      <span className="text-[10px] font-black text-zinc-500 dark:text-zinc-400 tracking-widest uppercase">
                        MAX RATING
                      </span>
                      <span className={`text-[9px] font-black px-1.5 py-0.2 rounded ${ratingTier.badgeClass}`}>
                        {ratingTier.tierName}
                      </span>
                    </div>
                    <div className={`text-3xl sm:text-4xl font-black tracking-tighter ${ratingTier.textClass}`}>
                      {activePlayerData?.rating ? activePlayerData.rating.toFixed(2) : "0.00"}
                    </div>
                  </div>

                  <div className="h-10 w-px bg-zinc-200 dark:bg-zinc-800" />

                  <div className="text-center">
                    <div className="text-[10px] font-black text-zinc-500 dark:text-zinc-400 tracking-widest mb-1 uppercase">
                      AVG RATING
                    </div>
                    <div className="text-3xl sm:text-4xl font-black text-sky-500 tracking-tighter">
                      {calculatedTotalRating.toFixed(2)}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {!activePlayerData ? (
              <div className="text-center py-20 bg-white/50 dark:bg-zinc-900/50 rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 p-8">
                <p className="text-zinc-600 dark:text-zinc-400 text-sm mb-4">
                  아직 동기화된 플레이 데이터가 없습니다.
                  <br />
                  CHUNITHM-NET에서 북마크릿을 실행해 데이터를 가져와 보세요.
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    onClick={() => setShowBookmarkletModal(true)}
                    className="px-5 py-2.5 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-xl text-sm transition-colors cursor-pointer"
                  >
                    북마크릿 가이드 보기
                  </button>
                  <Link
                    href="/u/demo"
                    className="px-5 py-2.5 bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 font-bold rounded-xl text-sm transition-colors"
                  >
                    샘플 데이터로 보기
                  </Link>
                </div>
              </div>
            ) : (
              <>
                {/* 레이팅 목표 분석 & 추천 곡 패널 */}
                <RatingTargetPanel
                  playerData={activePlayerData}
                  scoreIndex={scoreIndex}
                  dbVersion={dbVersion}
                  onSelectSong={(meta, score) => {
                    setSelectedSongMeta(meta);
                    setSelectedUserScore(score);
                  }}
                />

                {/* 탭 및 정렬 컨트롤러 바 (maishift 스타일) */}
                <div className="flex flex-col gap-3 bg-white/80 dark:bg-zinc-900/80 backdrop-blur-sm p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 shadow-xs">
                  <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-3">
                    {/* 세그먼트 탭 */}
                    <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-950/80 p-1 rounded-lg overflow-x-auto">
                      <button
                        onClick={() => setActiveTab("all")}
                        aria-pressed={activeTab === "all"}
                        className={`px-3 py-1.5 text-xs font-black rounded-md transition-all cursor-pointer shrink-0 ${
                          activeTab === "all"
                            ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs"
                            : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                        }`}
                      >
                        레이팅 (
                        {(activePlayerData.best?.length || 0) +
                          (activePlayerData.new?.length || 0)}
                        )
                      </button>
                      <button
                        onClick={() => setActiveTab("best")}
                        aria-pressed={activeTab === "best"}
                        className={`px-3 py-1.5 text-xs font-black rounded-md transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                          activeTab === "best"
                            ? "bg-amber-500 text-zinc-950 shadow-xs"
                            : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                        }`}
                      >
                        <span>BEST 30</span>
                        <span className="text-[10px] opacity-80">
                          ({activePlayerData.best?.length || 0})
                        </span>
                      </button>
                      <button
                        onClick={() => setActiveTab("new")}
                        aria-pressed={activeTab === "new"}
                        className={`px-3 py-1.5 text-xs font-black rounded-md transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                          activeTab === "new"
                            ? "bg-sky-500 text-white shadow-xs"
                            : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                        }`}
                      >
                        <span>NEW 20</span>
                        <span className="text-[10px] opacity-80">
                          ({activePlayerData.new?.length || 0})
                        </span>
                      </button>
                      <button
                        onClick={() => setActiveTab("records")}
                        aria-pressed={activeTab === "records"}
                        className={`px-3 py-1.5 text-xs font-black rounded-md transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                          activeTab === "records"
                            ? "bg-emerald-500 text-white shadow-xs"
                            : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                        }`}
                      >
                        <span>전체 기록</span>
                        <span className="text-[10px] opacity-80">
                          ({scoreIndex.allPlayed.length})
                        </span>
                      </button>
                    </div>

                    {/* 정렬 드롭다운 & 요약 미니 태그 */}
                    <div className="flex items-center justify-between lg:justify-end gap-3">
                      {tabStats && (
                        <div className="flex items-center gap-2 text-[11px] font-bold text-zinc-600 dark:text-zinc-400">
                          <span>
                            평균 상수{" "}
                            <strong className="text-zinc-900 dark:text-zinc-200">
                              {tabStats.avgConst}
                            </strong>
                          </span>
                          <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">•</span>
                          <span>
                            AJ <strong className="text-amber-500">{tabStats.ajCount}</strong>
                          </span>
                          <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">•</span>
                          <span>
                            FC <strong className="text-emerald-500">{tabStats.fcCount}</strong>
                          </span>
                        </div>
                      )}

                      <div className="flex items-center gap-1.5 bg-zinc-100 dark:bg-zinc-800/80 px-2 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700/60">
                        <label htmlFor="dashboard-sort" className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
                          정렬
                        </label>
                        <select
                          id="dashboard-sort"
                          value={sortBy}
                          onChange={(e) => setSortBy(e.target.value as SortType)}
                          className="bg-transparent text-xs font-bold text-zinc-700 dark:text-zinc-200 outline-none cursor-pointer"
                        >
                          <option value="rating" className="dark:bg-zinc-900">레이팅 순</option>
                          <option value="score" className="dark:bg-zinc-900">스코어 순</option>
                          <option value="constant" className="dark:bg-zinc-900">상수 순</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* 곡 검색 및 난이도 필터 바 */}
                  <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70">
                    <div className="relative flex-1">
                      <div
                        aria-hidden="true"
                        className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-zinc-400 text-xs"
                      >
                        🔍
                      </div>
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        aria-label="내 기록 곡명 검색"
                        placeholder="내 기록에서 곡명, 작곡가, 한국어 통칭(말쿠트, 포세이큰) 검색..."
                        className="w-full pl-8 pr-8 py-2 rounded-lg bg-zinc-100/80 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 focus:border-sky-500 outline-none text-xs font-bold transition"
                      />
                      {searchQuery && (
                        <button
                          onClick={() => setSearchQuery("")}
                          aria-label="검색어 지우기"
                          className="absolute inset-y-0 right-2.5 flex items-center text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 text-xs cursor-pointer"
                        >
                          ✕
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1 overflow-x-auto">
                      {(["ALL", "Master", "Ultima", "Expert", "Advanced", "Basic"] as DiffFilterType[]).map((df) => (
                        <button
                          key={df}
                          onClick={() => setDiffFilter(df)}
                          aria-pressed={diffFilter === df}
                          className={`px-2.5 py-1.5 text-[11px] font-black rounded-lg transition cursor-pointer shrink-0 ${
                            diffFilter === df
                              ? "bg-sky-600 text-white shadow-xs"
                              : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                          }`}
                        >
                          {df === "ALL" ? "전 난이도" : df.substring(0, 3).toUpperCase()}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 곡 카드 반응형 그리드 */}
                {displayedSongs.length === 0 ? (
                  <div className="text-center py-16 bg-white/50 dark:bg-zinc-900/50 rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 p-6">
                    <p className="text-sm font-bold text-zinc-600 dark:text-zinc-400 mb-2">
                      현재 탭({activeTab === "records" ? "전체 기록" : activeTab === "all" ? "레이팅" : activeTab.toUpperCase()})에서 일치하는 기록이 없습니다.
                    </p>
                    {matchingInAllRecords > 0 && (
                      <button
                        onClick={() => setActiveTab("records")}
                        className="mt-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm transition cursor-pointer"
                      >
                        전체 플레이 기록({matchingInAllRecords}건)에서 보기 →
                      </button>
                    )}
                  </div>
                ) : activeTab === "all" ? (
                  <div className="flex flex-col gap-6">
                    {/* 상단: BEST 30 섹션 */}
                    {(filteredBestSongs.length > 0 || (searchQuery === "" && diffFilter === "ALL")) && (
                      <section>
                        <div className="flex items-center justify-between mb-3">
                          <h2 className="text-base sm:text-lg font-black flex items-center gap-2 text-zinc-900 dark:text-white">
                            <span className="w-2 h-5 bg-amber-500 rounded-full" />
                            <span>BEST 30</span>
                            <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
                              ({filteredBestSongs.length})
                            </span>
                          </h2>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-black px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                              평균 RT {bestAvgRating.toFixed(2)}
                            </span>
                            <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400 hidden sm:inline">
                              Top 30 Records
                            </span>
                          </div>
                        </div>

                        {filteredBestSongs.length === 0 ? (
                          <div className="text-center py-8 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-500">
                            BEST 30 기록이 없습니다.
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3">
                            {filteredBestSongs.map((song, index) =>
                              renderSongCard(song, index, "best")
                            )}
                          </div>
                        )}
                      </section>
                    )}

                    {/* 하단: NEW 20 섹션 */}
                    {(filteredNewSongs.length > 0 || (searchQuery === "" && diffFilter === "ALL")) && (
                      <section>
                        <div className="flex items-center justify-between mb-3">
                          <h2 className="text-base sm:text-lg font-black flex items-center gap-2 text-zinc-900 dark:text-white">
                            <span className="w-2 h-5 bg-sky-500 rounded-full" />
                            <span>NEW 20</span>
                            <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
                              ({filteredNewSongs.length})
                            </span>
                          </h2>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-black px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20">
                              평균 RT {newAvgRating.toFixed(2)}
                            </span>
                            <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400 hidden sm:inline">
                              Recent / New Version Records
                            </span>
                          </div>
                        </div>

                        {filteredNewSongs.length === 0 ? (
                          <div className="text-center py-8 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-500">
                            NEW 20 기록이 없습니다.
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3">
                            {filteredNewSongs.map((song, index) =>
                              renderSongCard(song, index, "new")
                            )}
                          </div>
                        )}
                      </section>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3">
                      {visibleSongs.map((song: ChartScore, index: number) =>
                        renderSongCard(song, index, activeTab)
                      )}
                    </div>

                    {visibleSongs.length < displayedSongs.length && (
                      <div className="text-center mt-4">
                        <button
                          onClick={() => setPageLimit((prev) => prev + 60)}
                          className="px-6 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-black text-xs sm:text-sm shadow-md transition cursor-pointer"
                        >
                          더 보기 ({visibleSongs.length} / {displayedSongs.length})
                        </button>
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        )}
      </main>

      {/* 북마크릿 안내 모달 */}
      {showBookmarkletModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setShowBookmarkletModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="bookmarklet-modal-title"
            className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 max-w-lg w-full shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-4">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-sky-400" />
                <h3 id="bookmarklet-modal-title" className="text-base sm:text-lg font-black">
                  CHUNITHM SHIFT 북마크릿 등록
                </h3>
              </div>
              <button
                onClick={() => setShowBookmarkletModal(false)}
                aria-label="닫기"
                className="text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-200 text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <ol className="text-xs sm:text-sm space-y-2.5 text-zinc-700 dark:text-zinc-300 list-decimal list-inside mb-4">
              <li>아래의 북마크릿 코드를 복사합니다.</li>
              <li>브라우저 북마크바에서 아무 페이지나 북마크한 후, <strong>[수정]</strong>을 누릅니다.</li>
              <li>이름을 <code className="bg-zinc-100 dark:bg-zinc-800 px-1 py-0.5 rounded text-sky-600 dark:text-sky-400 font-bold">CHUNITHM SHIFT</code>로 변경하고, <strong>URL에 복사한 코드를 붙여넣기</strong>합니다.</li>
              <li>
                <strong>CHUNITHM-NET</strong>에 로그인한 상태에서 해당 북마크를 클릭하면 즉시 동기화가 시작됩니다!
              </li>
            </ol>

            <p className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 mb-3">
              🔒 SEGA ID와 비밀번호는 서버로 전송·저장되지 않으며, 로그인된 브라우저 세션 내에서만 안전하게 동작합니다.
            </p>

            <div className="relative mb-4">
              <textarea
                readOnly
                aria-label="북마크릿 코드"
                value={BOOKMARKLET_CODE}
                rows={3}
                className="w-full text-xs font-mono bg-zinc-100 dark:bg-zinc-950 p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 resize-none select-all focus:outline-none"
              />
            </div>

            <div className="flex gap-2">
              <button
                onClick={handleCopyBookmarklet}
                className="flex-1 py-2.5 px-4 bg-linear-to-r from-sky-500 to-indigo-600 hover:from-sky-600 hover:to-indigo-700 text-white font-black rounded-xl text-xs sm:text-sm transition-all cursor-pointer"
              >
                {copied ? "✅ 복사 완료!" : "📋 북마크릿 코드 복사"}
              </button>
              <button
                onClick={() => setShowBookmarkletModal(false)}
                className="py-2.5 px-4 bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 font-bold rounded-xl text-xs sm:text-sm transition cursor-pointer"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 최초 로그인/약관 미동의 시 개인정보 처리방침 동의 모달 */}
      {user && showTermsModal && (
        <PrivacyPolicyModal
          userId={user.uid}
          onAgreed={() => {
            setShowTermsModal(false);
            setPlayerData((prev) => (prev ? { ...prev, termsAgreed: true } : prev));
          }}
        />
      )}

      {/* 공개 프로필 설정 모달 */}
      {user && playerData && (
        <PublicProfileModal
          isOpen={showPublicModal}
          onClose={() => setShowPublicModal(false)}
          uid={user.uid}
          playerData={playerData}
          allPlayed={scoreIndex.allPlayed}
          onSaved={(handle, isPublic) => {
            setPlayerData((prev) =>
              prev ? { ...prev, publicHandle: handle, isProfilePublic: isPublic } : prev
            );
          }}
        />
      )}

      {/* 곡 상세 모달 (SDVX.in 채보 & YouTube @chunithm_humen 연동 + 전 난이도 기록) */}
      <SongDetailModal
        isOpen={!!selectedSongMeta}
        onClose={() => {
          setSelectedSongMeta(null);
          setSelectedUserScore(null);
        }}
        song={selectedSongMeta}
        userScore={selectedUserScore}
        userScores={
          selectedSongMeta && activePlayerData
            ? getUserScoresForSong(scoreIndex, selectedSongMeta)
            : undefined
        }
        hasSyncedData={!!activePlayerData}
        initialDiff={selectedUserScore?.difficulty}
      />

      {/* 데이터 출처 및 저작권 푸터 */}
      <Footer />

      {/* 모바일 하단 네비게이션 바 */}
      <BottomNav />
    </div>
  );
}
