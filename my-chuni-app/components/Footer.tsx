"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { SDVX_BASE_URL, YOUTUBE_HUMEN_CHANNEL } from "../lib/chartLinks";
import { useSongDB } from "../hooks/useSongDB";

export default function Footer() {
  const { songs, meta } = useSongDB();

  const totalCharts = useMemo(() => {
    let count = 0;
    for (const s of songs) {
      if (s.charts) count += Object.keys(s.charts).length;
    }
    return count;
  }, [songs]);

  const formattedDate = meta.generatedAt
    ? meta.generatedAt.substring(0, 10)
    : "2026-12-06";

  return (
    <footer className="mt-auto border-t border-zinc-200/80 dark:border-zinc-800/80 bg-white/60 dark:bg-zinc-950/60 backdrop-blur-sm text-zinc-700 dark:text-zinc-300 py-10 px-4 transition-colors">
      <div className="max-w-6xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-8">
          {/* 브랜드 및 DB 상태 */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center gap-2">
              <div
                aria-hidden="true"
                className="w-6 h-6 rounded-md bg-linear-to-br from-sky-400 to-indigo-600 flex items-center justify-center text-white font-black text-xs shadow-xs"
              >
                CS
              </div>
              <span className="text-sm font-black tracking-tighter bg-linear-to-r from-sky-500 to-indigo-500 bg-clip-text text-transparent">
                CHUNITHM SHIFT
              </span>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              CHUNITHM 레이팅 분석기 및 보면·상수 데이터베이스.
              <br />
              Best 30 / New 20 기록 관리, 목표 추천 및 고화질 이미지 저장을 지원합니다.
            </p>

            {/* 실시간 악곡 DB 기준일 배지 */}
            <div className="p-2.5 rounded-xl bg-zinc-100/90 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 flex flex-wrap items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
              <span>
                악곡 DB: <strong>{meta.gameVersion || "Mate"}</strong> ·{" "}
                <strong>{meta.songCount.toLocaleString()}곡</strong> ({totalCharts.toLocaleString()}채보) · 기준일{" "}
                <strong className="font-mono">{formattedDate}</strong>
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs font-mono text-zinc-500 dark:text-zinc-400 mt-0.5">
              <span>v1.3.0</span>
              <span aria-hidden="true">•</span>
              <a
                href="https://github.com/tronyelegg/chunishift"
                target="_blank"
                rel="noreferrer"
                className="hover:text-sky-600 dark:hover:text-sky-400 transition underline underline-offset-2"
              >
                GitHub
              </a>
            </div>
          </div>

          {/* 원본 출처 및 데이터 소스 (Attributions) */}
          <div className="flex flex-col gap-2.5">
            <h4 className="text-xs font-black uppercase tracking-wider text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
              <span aria-hidden="true">🔗</span>
              <span>데이터 출처 및 연동 (Credits)</span>
            </h4>
            <ul className="text-xs space-y-1.5 text-zinc-700 dark:text-zinc-300">
              <li>
                <a
                  href="https://chunimaru.fuwamofu.net"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-sky-600 dark:hover:text-sky-400 transition font-medium flex items-center justify-between group"
                >
                  <span>ChuniMaru (チュウニズム非公式ツール)</span>
                  <span className="text-[10px] text-zinc-500 dark:text-zinc-400 group-hover:text-sky-500">
                    악곡 &amp; 상수 API ↗
                  </span>
                </a>
              </li>
              <li>
                <a
                  href="https://reiwa.f5.si"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-sky-600 dark:hover:text-sky-400 transition font-medium flex items-center justify-between group"
                >
                  <span>Reiwa (CHUNITHM-NET Tools)</span>
                  <span className="text-[10px] text-zinc-500 dark:text-zinc-400 group-hover:text-sky-500">
                    북마크릿 스크래퍼 베이스 ↗
                  </span>
                </a>
              </li>
              <li>
                <a
                  href={SDVX_BASE_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-sky-600 dark:hover:text-sky-400 transition font-medium flex items-center justify-between group"
                >
                  <span>sdvx.in (CHUNITHM 譜面保管所)</span>
                  <span className="text-[10px] text-zinc-500 dark:text-zinc-400 group-hover:text-sky-500">
                    채보 이미지 아카이브 ↗
                  </span>
                </a>
              </li>
              <li>
                <a
                  href={YOUTUBE_HUMEN_CHANNEL}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-red-500 dark:hover:text-red-400 transition font-medium flex items-center justify-between group"
                >
                  <span>チュウニズム譜面保管所 (@chunithm_humen)</span>
                  <span className="text-[10px] text-zinc-500 dark:text-zinc-400 group-hover:text-red-500">
                    YouTube 채보 영상 ↗
                  </span>
                </a>
              </li>
              <li>
                <a
                  href="https://maimai.shiftpsh.com"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-sky-600 dark:hover:text-sky-400 transition font-medium flex items-center justify-between group"
                >
                  <span>maimai DX maishift</span>
                  <span className="text-[10px] text-zinc-500 dark:text-zinc-400 group-hover:text-sky-500">
                    UI/UX 디자인 영감 ↗
                  </span>
                </a>
              </li>
            </ul>
          </div>

          {/* 서비스 링크 & 안내 */}
          <div className="flex flex-col gap-2.5">
            <h4 className="text-xs font-black uppercase tracking-wider text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
              <span aria-hidden="true">⚡</span>
              <span>바로가기</span>
            </h4>
            <div className="grid grid-cols-2 gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <Link href="/" className="hover:text-sky-600 dark:hover:text-sky-400 transition">
                <span aria-hidden="true">🏠 </span>대시보드
              </Link>
              <Link href="/songs" className="hover:text-sky-600 dark:hover:text-sky-400 transition">
                <span aria-hidden="true">🎵 </span>상수표
              </Link>
              <Link href="/stats" className="hover:text-sky-600 dark:hover:text-sky-400 transition">
                <span aria-hidden="true">📊 </span>통계 &amp; 플레이트
              </Link>
              <Link
                href="/level-distribution"
                className="hover:text-sky-600 dark:hover:text-sky-400 transition"
              >
                <span aria-hidden="true">📈 </span>레벨별 분포
              </Link>
              <Link href="/export" className="hover:text-sky-600 dark:hover:text-sky-400 transition">
                <span aria-hidden="true">📸 </span>사진관
              </Link>
              <Link href="/u/demo" className="hover:text-sky-600 dark:hover:text-sky-400 transition">
                <span aria-hidden="true">👀 </span>샘플 프로필
              </Link>
            </div>
            <p className="text-[11px] text-zinc-600 dark:text-zinc-400 leading-tight mt-1">
              SEGA ID와 비밀번호는 서버로 전송·저장되지 않으며, 모든 동기화는 브라우저 내부에서 안전하게 실행됩니다.
            </p>
          </div>
        </div>

        {/* 저작권 및 면책 조항 */}
        <div className="border-t border-zinc-200/60 dark:border-zinc-800/60 pt-6 flex flex-col sm:flex-row justify-between items-center gap-4 text-[11px] text-zinc-600 dark:text-zinc-400">
          <p className="text-center sm:text-left">
            CHUNITHM is a registered trademark of <strong>SEGA CORPORATION</strong>.
            <br className="hidden sm:inline" />
            CHUNITHM SHIFT is an unofficial non-commercial fan project and is not affiliated with or endorsed by SEGA.
          </p>
          <p className="font-mono text-center sm:text-right">
            © {new Date().getFullYear()} CHUNITHM SHIFT. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
