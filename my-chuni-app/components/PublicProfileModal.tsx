"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  normalizeHandle,
  savePublicProfileSettings,
  validateHandle,
} from "../lib/publicProfile";
import type { ChartScore, PlayerData } from "../lib/types";

interface PublicProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  uid: string;
  playerData: PlayerData;
  allPlayed: ChartScore[];
  onSaved: (handle: string, isPublic: boolean) => void;
}

export default function PublicProfileModal({
  isOpen,
  onClose,
  uid,
  playerData,
  allPlayed,
  onSaved,
}: PublicProfileModalProps) {
  const [handleInput, setHandleInput] = useState(playerData.publicHandle || "");
  const [isPublic, setIsPublic] = useState(Boolean(playerData.isProfilePublic));
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setHandleInput(playerData.publicHandle || "");
    setIsPublic(Boolean(playerData.isProfilePublic));
    setErrorMsg(null);
    setSavedNotice(false);
  }, [isOpen, playerData.publicHandle, playerData.isProfilePublic]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const cleanHandle = normalizeHandle(handleInput);
  const previewUrl = `https://chunishift.vercel.app/u/${cleanHandle || "your-handle"}`;

  const handleSave = async () => {
    const validationErr = validateHandle(cleanHandle);
    if (validationErr) {
      setErrorMsg(validationErr);
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    setSavedNotice(false);
    try {
      const res = await savePublicProfileSettings(
        uid,
        cleanHandle,
        isPublic,
        playerData.publicHandle,
        playerData,
        allPlayed
      );
      onSaved(res.handle, res.isPublic);
      setSavedNotice(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "저장 중 오류가 발생했습니다.");
    } finally {
      setSaving(false);
    }
  };

  const handleCopyUrl = async () => {
    if (!cleanHandle) return;
    try {
      await navigator.clipboard.writeText(previewUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // 클립보드 복사 실패 시 무시
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="public-profile-modal-title"
        className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 max-w-lg w-full shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="text-lg">🔗</span>
            <h3 id="public-profile-modal-title" className="text-base sm:text-lg font-black">
              공개 프로필 링크 설정
            </h3>
          </div>
          <button
            onClick={onClose}
            aria-label="닫기"
            className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 flex items-center justify-center text-sm font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>

        <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed mb-4">
          원하는 영문 핸들을 설정하고 공개를 허용하면, 로그인하지 않은 친구에게도 내 Best 30 / New 20 레이팅 페이지를 링크로 공유할 수 있습니다. (언제든 비공개로 전환 가능)
        </p>

        <div className="space-y-4 mb-5">
          <div>
            <label htmlFor="public-handle-input" className="block text-xs font-black text-zinc-700 dark:text-zinc-300 mb-1.5">
              프로필 핸들 (3~24자 영문 소문자·숫자·-·_)
            </label>
            <div className="flex items-center rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 overflow-hidden focus-within:border-sky-500">
              <span className="px-3 py-2.5 text-xs font-mono text-zinc-500 bg-zinc-100 dark:bg-zinc-900 border-r border-zinc-200 dark:border-zinc-800 shrink-0">
                /u/
              </span>
              <input
                id="public-handle-input"
                type="text"
                value={handleInput}
                onChange={(e) => setHandleInput(e.target.value)}
                placeholder="예: chuni_player"
                className="flex-1 px-3 py-2.5 text-sm font-mono font-bold bg-transparent outline-none text-zinc-900 dark:text-white"
              />
            </div>
          </div>

          <label className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 cursor-pointer">
            <div>
              <span className="text-xs font-black text-zinc-900 dark:text-white block">
                공개 프로필 활성화 (옵트인)
              </span>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                켜면 닉네임·레이팅·BEST 30·NEW 20 기록이 외부에 공개됩니다.
              </span>
            </div>
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="w-4 h-4 accent-sky-500 cursor-pointer"
            />
          </label>

          {cleanHandle && (
            <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/60 flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono text-sky-700 dark:text-sky-300 truncate">
                {previewUrl}
              </span>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-black shrink-0 cursor-pointer"
              >
                {copied ? "복사됨 ✓" : "링크 복사"}
              </button>
            </div>
          )}

          {errorMsg && (
            <p className="text-xs font-bold text-red-500 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl p-3">
              {errorMsg}
            </p>
          )}

          {savedNotice && (
            <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 rounded-xl p-3 flex items-center justify-between gap-2">
              <span>✓ 공개 프로필 설정이 저장되었습니다!</span>
              {isPublic && cleanHandle && (
                <Link
                  href={`/u/${cleanHandle}`}
                  target="_blank"
                  className="underline font-black shrink-0"
                >
                  페이지 열기 ↗
                </Link>
              )}
            </div>
          )}
        </div>

        <div className="flex gap-2">
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex-1 py-2.5 px-4 bg-linear-to-r from-sky-500 to-indigo-600 hover:from-sky-600 hover:to-indigo-700 disabled:opacity-50 text-white font-black rounded-xl text-xs sm:text-sm transition cursor-pointer"
          >
            {saving ? "저장 중..." : "설정 저장하기"}
          </button>
          <button
            onClick={onClose}
            className="py-2.5 px-4 bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 font-bold rounded-xl text-xs sm:text-sm transition cursor-pointer"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}
