import { supabase } from '../lib/supabase';
import { HISTORY_LIMIT, isHistoryEntry } from '../storage/history';
import type { HistoryEntry } from '../types/history';

/**
 * Espelha uma partida na tabela `game_history` (upsert por usuario + id do aparelho).
 * Falha em silencio (false) sem Supabase, sem a tabela (migration 002 pendente) ou com erro de rede.
 */
export async function saveHistoryEntryCloud(userId: string, entry: HistoryEntry): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from('game_history').upsert(
      {
        user_id: userId,
        client_id: entry.id,
        played_at: new Date(entry.playedAt).toISOString(),
        kind: entry.kind,
        mode: entry.mode,
        difficulty: entry.difficulty,
        source_name: entry.sourceName,
        score: entry.score,
        correct: entry.correct,
        total: entry.total,
        is_ranked: entry.online?.isRanked ?? false,
        payload: entry,
      },
      { onConflict: 'user_id,client_id' }
    );
    return !error;
  } catch {
    return false;
  }
}

/** Partidas do usuario na nuvem (mais recentes primeiro). Devolve [] em qualquer falha. */
export async function fetchHistoryCloud(userId: string, limit: number = HISTORY_LIMIT): Promise<HistoryEntry[]> {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from('game_history')
      .select('payload')
      .eq('user_id', userId)
      .order('played_at', { ascending: false })
      .limit(limit);
    if (error || !Array.isArray(data)) return [];
    return data.map((row: { payload: unknown }) => row.payload).filter(isHistoryEntry);
  } catch {
    return [];
  }
}
