"use client";

import { useEffect, useMemo, useState } from "react";
import { onAuthStateChanged, User } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { buildUserScoreIndex, type UserScoreIndex } from "../lib/rating";
import type { PlayerData } from "../lib/types";

export function usePlayerData() {
  const [user, setUser] = useState<User | null>(null);
  const [playerData, setPlayerData] = useState<PlayerData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        try {
          const docSnap = await getDoc(doc(db, "users", currentUser.uid));
          if (docSnap.exists()) {
            setPlayerData(docSnap.data() as PlayerData);
          } else {
            setPlayerData(null);
          }
        } catch (error) {
          console.error("플레이어 데이터 로드 에러:", error);
        }
      } else {
        setPlayerData(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const scoreIndex: UserScoreIndex = useMemo(
    () => buildUserScoreIndex(playerData),
    [playerData]
  );

  return { user, playerData, setPlayerData, scoreIndex, loading };
}
