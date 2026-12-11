"use client";

import { useEffect, useSyncExternalStore } from "react";
import {
  getSongDBMetaSnapshot,
  getSongDBVersionSnapshot,
  getSongListSnapshot,
  hydrateLiveSongDB,
  subscribeSongDB,
} from "../lib/rating";

const CACHE_KEY = "chunishift_live_songdb_v1";
const CACHE_TTL_MS = 30 * 60 * 1000; // 30분

let liveSyncPromise: Promise<void> | null = null;

async function ensureLiveSongDB(): Promise<void> {
  if (typeof window === "undefined") return;
  if (liveSyncPromise) return liveSyncPromise;

  liveSyncPromise = (async () => {
    try {
      // 1. 세션 스토리지 캐시 먼저 확인
      try {
        const cachedRaw = sessionStorage.getItem(CACHE_KEY);
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw);
          if (cached && cached.savedAt && Date.now() - cached.savedAt < CACHE_TTL_MS && cached.data) {
            hydrateLiveSongDB(cached.data);
            return;
          }
        }
      } catch {
        // sessionStorage 접근/파싱 실패 시 무시
      }

      // 2. 최신 API Route Handler 조회
      const res = await fetch("/api/songdb");
      if (!res.ok) return;

      const data = await res.json();
      if (data && Array.isArray(data.songs) && data.songs.length > 0) {
        hydrateLiveSongDB(data);
        try {
          sessionStorage.setItem(
            CACHE_KEY,
            JSON.stringify({ savedAt: Date.now(), data })
          );
        } catch {
          // 용량 초과 등 스토리지 에러 무시
        }
      }
    } catch (err) {
      console.warn("실시간 악곡 DB 동기화 실패 (로컬 DB 사용):", err);
    }
  })();

  return liveSyncPromise;
}

export function useSongDB() {
  const songs = useSyncExternalStore(
    subscribeSongDB,
    getSongListSnapshot,
    getSongListSnapshot
  );
  const version = useSyncExternalStore(
    subscribeSongDB,
    getSongDBVersionSnapshot,
    getSongDBVersionSnapshot
  );
  const meta = useSyncExternalStore(
    subscribeSongDB,
    getSongDBMetaSnapshot,
    getSongDBMetaSnapshot
  );

  useEffect(() => {
    void ensureLiveSongDB();
  }, []);

  return { songs, version, meta };
}
