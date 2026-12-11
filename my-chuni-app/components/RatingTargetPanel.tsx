"use client";

import { useEffect, useMemo, useState } from "react";
import { analyzeRatingTargets } from "../lib/ratingAdvisor";
import { getJacketUrl } from "../lib/proxy";
import type { UserScoreIndex } from "../lib/rating";
import type { ChartScore, PlayerData, SongItem } from "../lib/types";

interface RatingTargetPanelProps {
  playerData: PlayerData;
  scoreIndex: UserScoreIndex;
  dbVersion: number;
  onSelectSong: (songMeta: SongItem, userScore: ChartScore) => void;
}

function AdvisorJacket({ songId, title }: { songId?: string; title: string }) {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    setStage(0);
  }, [songId]);

  const src = getJacketUrl(songId, stage);
  return src && stage < 2 ? (
    <img
      src={src}
      alt={title}
      width={48}
      height={48}
      crossOrigin="anonymous"
      onError={() => setStage((prev) => prev + 1)}
      className="w-12 h-12 rounded-lg object-cover shrink-0 bg-zinc-200 dark:bg-zinc-800"
      loading="lazy"
    />
  ) : (
    <div className="w-12 h-12 rounded-lg bg-zinc-200 dark:bg-zinc-800 flex items-center justify-center text-sm font-black text-zinc-500 shrink-0">
      ♪
    </div>
  );
}

export default function RatingTargetPanel({
  playerData,
  scoreIndex,
  dbVersion,
  onSelectSong,
}: RatingTargetPanelProps) {
  const [isOpen, setIsOpen] = useState(true);

  const analysis = useMemo(
    () => analyzeRatingTargets(playerData, scoreIndex),
    [playerData, scoreIndex, dbVersion]
  );

  if (!analysis) return null;

  return (
    <section className="rounded-2xl bg-white/85 dark:bg-zinc-900/85 backdrop-blur-sm border border-zinc-200/90 dark:border-zinc-800/90 shadow-sm overflow-hidden">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className="w-full px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-left hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition cursor-pointer"
      >
        <div className="flex items-center gap-2.5 flex-wrap">
          <span aria-hidden="true" className="text-lg">🎯</span>
          <h3 className="text-sm sm:text-base font-black text-zinc-900 dark:text-white">
            레이팅 목표 분석 &amp; 추천 곡
          </h3>
          <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
            {analysis.currentAvg.toFixed(2)} ➔ {analysis.nextStepRating.toFixed(2)} (합계 +
            {analysis.neededTrackRatingSum.toFixed(2)} 필요)
          </span>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-bold text-zinc-600 dark:text-zinc-400">
          <span>
            BEST 하한선 <strong className="text-amber-600 dark:text-amber-400 font-mono">{analysis.bestFloor.toFixed(2)}</strong>
          </span>
          <span aria-hidden="true">•</span>
          <span>
            NEW 하한선 <strong className="text-sky-600 dark:text-sky-400 font-mono">{analysis.newFloor.toFixed(2)}</strong>
          </span>
          <span className="ml-1 text-zinc-500 font-black">
            {isOpen ? "접기 ▲" : "펼치기 ▼"}
          </span>
        </div>
      </button>

      {isOpen && (
        <div className="px-4 sm:px-6 pb-5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70">
          {analysis.recommendations.length === 0 ? (
            <p className="text-xs text-zinc-500 dark:text-zinc-400 py-4 text-center">
              현재 B30/N20 기준 단기간에 +0.05 이상 상승 가능한 추천 후보가 없습니다.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {analysis.recommendations.slice(0, 6).map((rec, idx) => {
                const diffShort = rec.song.difficulty.substring(0, 3).toUpperCase();
                const slotBadge = !rec.isInCurrentTop
                  ? rec.isNewSlot
                    ? "NEW 20 신규 진입"
                    : "BEST 30 신규 진입"
                  : rec.isNewSlot
                  ? "NEW 20 갱신"
                  : "BEST 30 갱신";

                return (
                  <button
                    key={`${rec.song.title}-${rec.song.difficulty}-${idx}`}
                    type="button"
                    onClick={() => {
                      const fallbackMeta: SongItem = rec.meta || {
                        idx: rec.song.idx || 0,
                        id: rec.song.title,
                        title: rec.song.title,
                        artist: "Unknown",
                        genre: "ORIGINAL",
                        charts: {},
                      };
                      onSelectSong(fallbackMeta, rec.song);
                    }}
                    className="flex items-start gap-3 p-3 rounded-xl bg-zinc-50/90 dark:bg-zinc-950/70 border border-zinc-200/80 dark:border-zinc-800 hover:border-sky-500/60 dark:hover:border-sky-500/60 text-left transition hover:-translate-y-0.5 hover:shadow-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                  >
                    <AdvisorJacket songId={rec.meta?.img} title={rec.song.title} />

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <span
                          className={`text-[9px] font-black px-1.5 py-0.2 rounded ${
                            rec.isNewSlot
                              ? "bg-sky-500/15 text-sky-600 dark:text-sky-400"
                              : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          {slotBadge}
                        </span>
                        <span className="text-[11px] font-mono font-black text-emerald-600 dark:text-emerald-400 shrink-0">
                          +{rec.trackRatingGain.toFixed(2)} RT
                        </span>
                      </div>

                      <div
                        title={rec.song.title}
                        className="text-xs font-black text-zinc-900 dark:text-white truncate"
                      >
                        {rec.song.title}
                      </div>

                      <div className="text-[10.5px] font-mono text-zinc-600 dark:text-zinc-300 mt-0.5 flex items-center gap-1 flex-wrap">
                        <span className="font-sans font-bold text-zinc-500 dark:text-zinc-400">
                          {diffShort}
                        </span>
                        <span>{rec.currentScore.toLocaleString()}</span>
                        <span aria-hidden="true">➔</span>
                        <strong className="text-sky-600 dark:text-sky-400">
                          {rec.targetRank}
                        </strong>
                        <span className="text-zinc-500 dark:text-zinc-400">
                          (+{rec.scoreDelta.toLocaleString()})
                        </span>
                      </div>

                      {rec.reachesNextStep && (
                        <div className="mt-1 inline-block text-[9px] font-black px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                          ✨ 달성 시 전체 레이팅 +0.01!
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
