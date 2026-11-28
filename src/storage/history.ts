import type { HistoryEntry } from '../types/history';

const STORAGE_KEY = 'tuneapp.history.v1';

/** Maximo de partidas guardadas no aparelho (as mais antigas saem primeiro). */
export const HISTORY_LIMIT = 100;

/** Confere o minimo necessario para tratar o valor como uma partida do historico. */
export function isHistoryEntry(value: unknown): value is HistoryEntry {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Partial<HistoryEntry>;
  return typeof item.id === 'string' && typeof item.playedAt === 'number' && Array.isArray(item.rounds);
}

function save(entries: HistoryEntry[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Armazenamento indisponivel (modo privado, cota): o historico segue em memoria nesta sessao.
  }
}

/** Partidas salvas no aparelho, mais recentes primeiro. */
export function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isHistoryEntry) : [];
  } catch {
    return [];
  }
}

/** Insere a partida no topo (substituindo uma de mesmo id) e devolve a lista gravada. */
export function addHistoryEntry(entry: HistoryEntry): HistoryEntry[] {
  const next = [entry, ...loadHistory().filter((e) => e.id !== entry.id)].slice(0, HISTORY_LIMIT);
  save(next);
  return next;
}

export function getHistoryEntry(id: string): HistoryEntry | null {
  return loadHistory().find((e) => e.id === id) ?? null;
}

export function clearHistory(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Sem armazenamento: nada para limpar.
  }
}

/** Une duas listas por id (o item de `a` vence), mais recentes primeiro, limitada a HISTORY_LIMIT. */
export function mergeHistory(a: HistoryEntry[], b: HistoryEntry[]): HistoryEntry[] {
  const byId = new Map<string, HistoryEntry>();
  for (const entry of [...a, ...b]) {
    if (!byId.has(entry.id)) byId.set(entry.id, entry);
  }
  return [...byId.values()].sort((x, y) => y.playedAt - x.playedAt).slice(0, HISTORY_LIMIT);
}
