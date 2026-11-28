import type { TranslationKey } from '../../context/LanguageContext';
import { formatMsShort } from '../../game/time';
import type { SourceType } from '../../types/game';
import type { HistoryEntry, HistoryKind, HistoryResult } from '../../types/history';
import type { ChipTone } from '../ui/Chip';

export type TFunction = (key: TranslationKey, params?: Record<string, string | number>) => string;

/** Emoji usado quando a fonte nao tem imagem. */
export const SOURCE_EMOJI: Record<SourceType, string> = {
  artist: '🎤',
  playlist: '🎧',
  genre: '🎸',
  chart: '🔥',
  decade: '📼',
  random: '🎲',
  dna: '🧬',
};

export const KIND_LABEL_KEY: Record<HistoryKind, TranslationKey> = {
  solo: 'histFilterSolo',
  local_versus: 'histFilterVersus',
  online: 'histFilterOnline',
};

const RESULT_INFO: Record<HistoryResult, { tone: ChipTone; labelKey: TranslationKey; icon: string }> = {
  win: { tone: 'green', labelKey: 'histWin', icon: '🏆' },
  loss: { tone: 'pink', labelKey: 'histLoss', icon: '💔' },
  draw: { tone: 'yellow', labelKey: 'histDraw', icon: '🤝' },
};

export function resultInfo(result: HistoryResult) {
  return RESULT_INFO[result];
}

/** Variacao de MMR (so partidas online ranqueadas com antes e depois conhecidos). */
export function mmrDelta(entry: HistoryEntry): number | null {
  const online = entry.online;
  if (!online || !online.isRanked || online.mmrBefore === null || online.mmrAfter === null) return null;
  return online.mmrAfter - online.mmrBefore;
}

/** "+12", "-8" ou "0". */
export function signed(n: number): string {
  return n > 0 ? `+${n}` : String(n);
}

export function formatNumber(n: number, language: string): string {
  return n.toLocaleString(language);
}

/** "3.482s" a partir de milissegundos (usa formatMsShort). */
export function formatSeconds(ms: number): string {
  return `${formatMsShort(ms)}s`;
}

/** Meia-noite local do dia de `ms`. */
export function startOfDay(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** Data amigavel: "Hoje, 15:30", "Ontem, 09:10" ou data curta ("27 de nov. de 2026"). */
export function formatPlayedAt(playedAt: number, language: string, t: TFunction, now: number = Date.now()): string {
  const days = Math.round((startOfDay(now) - startOfDay(playedAt)) / 86_400_000);
  const when = new Date(playedAt);
  if (days === 0 || days === 1) {
    const time = new Intl.DateTimeFormat(language, { hour: '2-digit', minute: '2-digit' }).format(when);
    return t(days === 0 ? 'histToday' : 'histYesterday', { time });
  }
  return new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', year: 'numeric' }).format(when);
}
