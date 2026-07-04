import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { api, session } from "./api";

type Ctx = {
  code: string | null;
  playerId: string | null;
  pseudo: string;
  avatar: string | null;
  state: any;
  gameData: any;
  loading: boolean;
  setLocal: (pseudo: string, avatar: string | null) => void;
  joinRoom: (code: string, pseudo: string, avatar: string | null) => Promise<void>;
  refresh: () => Promise<void>;
  clearNotifsLocal: () => Promise<void>;
  logout: () => Promise<void>;
};

const GameCtx = createContext<Ctx | null>(null);

export function GameProvider({ children }: { children: React.ReactNode }) {
  const [code, setCode] = useState<string | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [pseudo, setPseudo] = useState("Joueur");
  const [avatar, setAvatar] = useState<string | null>(null);
  const [state, setState] = useState<any>(null);
  const [gameData, setGameData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const pollRef = useRef<any>(null);

  const refresh = useCallback(async () => {
    if (!code || !playerId) return;
    try {
      const s = await api.state(code, playerId);
      setState(s);
    } catch (e) {
      console.log("state error", e);
    }
  }, [code, playerId]);

  useEffect(() => {
    (async () => {
      try {
        const gd = await api.gameData();
        setGameData(gd);
      } catch (e) { console.log("gd err", e); }
      const s = await session.load();
      setPseudo(s.pseudo);
      setAvatar(s.avatar);
      if (s.code && s.playerId) {
        setCode(s.code);
        setPlayerId(s.playerId);
      }
      setLoading(false);
    })();
  }, []);

  useEffect(() => {
    if (!code || !playerId) return;
    refresh();
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(refresh, 2500);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [code, playerId, refresh]);

  const joinRoom = async (c: string, ps: string, av: string | null) => {
    const res = await api.join({ code: c, pseudo: ps, avatar: av });
    setCode(c);
    setPlayerId(res.player_id);
    setPseudo(ps);
    setAvatar(av);
    await session.save(c, res.player_id, ps, av);
  };

  const setLocal = (ps: string, av: string | null) => {
    setPseudo(ps);
    setAvatar(av);
    if (code && playerId) {
      api.profile(code, { player_id: playerId, pseudo: ps, avatar: av }).catch(() => {});
    }
    session.save(code || "", playerId || "", ps, av).catch(() => {});
  };

  const clearNotifsLocal = async () => {
    if (!code || !playerId) return;
    try { await api.clearNotifs(code, playerId); await refresh(); } catch {}
  };

  const logout = async () => {
    await session.clear();
    setCode(null);
    setPlayerId(null);
    setState(null);
  };

  return (
    <GameCtx.Provider value={{ code, playerId, pseudo, avatar, state, gameData, loading, setLocal, joinRoom, refresh, clearNotifsLocal, logout }}>
      {children}
    </GameCtx.Provider>
  );
}

export function useGame() {
  const c = useContext(GameCtx);
  if (!c) throw new Error("GameProvider missing");
  return c;
}
