import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { fetchHistoryCloud, saveHistoryEntryCloud } from '../services/history';
import { loadHistory, mergeHistory } from '../storage/history';
import type { HistoryEntry } from '../types/history';

/** Maximo de partidas locais enviadas para a nuvem por carregamento (backfill). */
const BACKFILL_LIMIT = 50;

export interface GameHistoryState {
  /** Mais recentes primeiro (local + nuvem, sem duplicatas). */
  entries: HistoryEntry[];
  loading: boolean;
  /** Recarrega local e nuvem. */
  reload: () => Promise<void>;
}

/** Historico de partidas: local imediato e, com login, mesclado com a nuvem (+ backfill best-effort). */
export function useGameHistory(): GameHistoryState {
  const auth = useAuth();
  const userId = auth.isAuthenticated && auth.user ? auth.user.id : null;

  const [entries, setEntries] = useState<HistoryEntry[]>(() => loadHistory());
  const [loading, setLoading] = useState(userId !== null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const sync = useCallback(
    async (isActive: () => boolean): Promise<void> => {
      if (!isActive()) return;
      if (userId === null) {
        const local = loadHistory();
        setEntries((current) =>
          current.length === local.length && current.every((entry, index) => entry.id === local[index].id)
            ? current
            : local
        );
        setLoading(false);
        return;
      }

      setEntries(loadHistory());

      setLoading(true);
      const cloud = await fetchHistoryCloud(userId).catch(() => [] as HistoryEntry[]);
      if (!isActive()) return;

      // Le o local de novo: uma partida pode ter sido salva enquanto a nuvem respondia.
      const local = loadHistory();
      setEntries(mergeHistory(local, cloud));
      setLoading(false);

      const known = new Set(cloud.map((entry) => entry.id));
      const missing = local.filter((entry) => !known.has(entry.id)).slice(0, BACKFILL_LIMIT);
      await Promise.allSettled(missing.map((entry) => saveHistoryEntryCloud(userId, entry)));
    },
    [userId]
  );

  useEffect(() => {
    let active = true;
    void sync(() => active);
    return () => {
      active = false;
    };
  }, [sync]);

  const reload = useCallback(() => sync(() => mounted.current), [sync]);

  return { entries, loading, reload };
}
