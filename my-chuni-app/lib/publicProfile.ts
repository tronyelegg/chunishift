import { deleteDoc, doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "../firebase";
import type { ChartScore, PlayerData, PublicProfileData } from "./types";

const HANDLE_REGEX = /^[a-z0-9_-]{3,24}$/;

export function normalizeHandle(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateHandle(raw: string): string | null {
  const clean = normalizeHandle(raw);
  if (!HANDLE_REGEX.test(clean)) {
    return "핸들은 3~24자의 영문 소문자, 숫자, 하이픈(-), 밑줄(_)만 사용할 수 있습니다.";
  }
  if (clean === "demo") {
    return "'demo'는 샘플 미리보기용 예약 핸들입니다. 다른 핸들을 입력해 주세요.";
  }
  return null;
}

export function buildPublicProfilePayload(
  uid: string,
  handle: string,
  isPublic: boolean,
  playerData: PlayerData,
  allPlayed: ChartScore[]
): PublicProfileData {
  const source = allPlayed.length > 0 ? allPlayed : [...(playerData.best || []), ...(playerData.new || [])];
  let ajCount = 0;
  let fcCount = 0;
  let sssPlusCount = 0;
  let sssCount = 0;

  for (const s of source) {
    if (s.isAllJustice) ajCount++;
    if (s.isFullCombo || s.isAllJustice) fcCount++;
    if (s.score >= 1009000) sssPlusCount++;
    if (s.score >= 1007500) sssCount++;
  }

  return {
    uid,
    handle,
    isPublic,
    name: playerData.name || "PLAYER",
    level: playerData.level || 0,
    rating: playerData.rating || 0,
    playCount: playerData.playCount ?? 0,
    characterImage: playerData.characterImage ?? null,
    classEmblem: playerData.classEmblem ?? "",
    honor: playerData.honor ?? "",
    subHonor: playerData.subHonor ?? "",
    updatedAt: playerData.updatedAt ?? new Date().toISOString(),
    best: playerData.best ?? [],
    new: playerData.new ?? [],
    totalPlayedCount: source.length,
    ajCount,
    fcCount,
    sssPlusCount,
    sssCount,
  };
}

export async function savePublicProfileSettings(
  uid: string,
  newHandle: string,
  isPublic: boolean,
  prevHandle: string | undefined,
  playerData: PlayerData,
  allPlayed: ChartScore[]
): Promise<{ handle: string; isPublic: boolean }> {
  const cleanHandle = normalizeHandle(newHandle);
  const errorMsg = validateHandle(cleanHandle);
  if (errorMsg) {
    throw new Error(errorMsg);
  }

  const targetRef = doc(db, "publicProfiles", cleanHandle);
  const existingSnap = await getDoc(targetRef);
  if (existingSnap.exists()) {
    const existingData = existingSnap.data() as PublicProfileData;
    if (existingData.uid !== uid) {
      throw new Error("이미 사용 중인 핸들입니다. 다른 핸들을 선택해 주세요.");
    }
  }

  const payload = buildPublicProfilePayload(uid, cleanHandle, isPublic, playerData, allPlayed);
  await setDoc(targetRef, payload);

  if (prevHandle && prevHandle !== cleanHandle) {
    try {
      await deleteDoc(doc(db, "publicProfiles", prevHandle));
    } catch {
      // 이전 핸들 문서가 없거나 이미 삭제된 경우 무시
    }
  }

  await setDoc(
    doc(db, "users", uid),
    {
      publicHandle: cleanHandle,
      isProfilePublic: isPublic,
    },
    { merge: true }
  );

  return { handle: cleanHandle, isPublic };
}
