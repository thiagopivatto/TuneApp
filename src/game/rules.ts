import { Difficulty, GameMode, GameSettings, SnippetStart } from '../types/game';

/** Duração padrão de um preview, usada quando o navegador ainda não sabe a real. */
const PREVIEW_SECONDS = 30;

/**
 * Segundo em que a prévia começa: início (0), meio (~35%) ou sorteado na primeira metade.
 * Sempre sobra áudio para o tempo da rodada mais o bônus de tempo, senão o som acabaria antes do relógio.
 */
export function snippetOffsetSeconds(
  start: SnippetStart | undefined,
  durationSeconds: number,
  limitMs: number,
  random: () => number = Math.random
): number {
  if (!start || start === 'start') return 0;
  const duration = Number.isFinite(durationSeconds) && durationSeconds > 0 ? durationSeconds : PREVIEW_SECONDS;
  const wanted = start === 'chorus' ? duration * 0.35 : random() * duration * 0.5;
  const room = duration - (limitMs + TIME_BONUS_MS) / 1000 - 1;
  return Math.max(0, Math.min(wanted, room));
}

/** Tempo entre o palpite (ou fim do tempo) e a proxima musica. */
export const REVEAL_MS = 2000;
export const COUNTDOWN_START = 3;
/** Um passo da abertura 3-2-1-GO: o número, o anel e o som usam o mesmo intervalo. */
export const COUNTDOWN_STEP_MS = 1000;
export const TIME_BONUS_MS = 5000;
export const SURVIVAL_LIVES = 3;
/** Tempo total da maratona: vale acertar o máximo de músicas antes dele acabar. */
export const MARATHON_MS = 90_000;
/** Abaixo disso não cabe outra música, então a maratona encerra. */
export const MARATHON_MIN_ROUND_MS = 1000;
export const DOUBLE_PENALTY = 100;
export const MAX_COMPLETE_ATTEMPTS = 3;

/** O tempo não muda com a dificuldade: fácil, médio e difícil usam o mesmo limite. */
const SAME_TIME: Record<GameMode, number> = {
  classic: 10000,
  artist: 10000,
  complete: 22000,
  snippets: 24000,
  survival: 10000,
  year: 10000,
  marathon: MARATHON_MS,
};

const BASE_LIMITS: Record<GameMode, Record<Difficulty, number>> = {
  classic: { easy: SAME_TIME.classic, medium: SAME_TIME.classic, hard: SAME_TIME.classic },
  artist: { easy: SAME_TIME.artist, medium: SAME_TIME.artist, hard: SAME_TIME.artist },
  complete: { easy: SAME_TIME.complete, medium: SAME_TIME.complete, hard: SAME_TIME.complete },
  snippets: { easy: SAME_TIME.snippets, medium: SAME_TIME.snippets, hard: SAME_TIME.snippets },
  survival: { easy: SAME_TIME.survival, medium: SAME_TIME.survival, hard: SAME_TIME.survival },
  year: { easy: SAME_TIME.year, medium: SAME_TIME.year, hard: SAME_TIME.year },
  marathon: { easy: SAME_TIME.marathon, medium: SAME_TIME.marathon, hard: SAME_TIME.marathon },
};

export function getBaseTimeLimit(mode: GameMode, difficulty: Difficulty): number {
  return BASE_LIMITS[mode][difficulty];
}

export function getRoundTimeLimit(settings: GameSettings, survivalCorrect: number): number {
  const base = getBaseTimeLimit(settings.mode, settings.difficulty);
  if (settings.mode !== 'survival') return base;
  const floor = Math.min(base, 4000);
  return Math.max(floor, base - 500 * Math.floor(survivalCorrect / 5));
}

export interface SnippetStage {
  /** Momento (ms desde o inicio da rodada) em que o trecho comeca a tocar. */
  start: number;
  /** Duracao do trecho em ms. */
  duration: number;
  /** Multiplicador de pontos para respostas dadas neste estagio. */
  factor: number;
}

export const SNIPPET_STAGES: SnippetStage[] = [
  { start: 0, duration: 1000, factor: 2 },
  { start: 2500, duration: 3000, factor: 1.5 },
  { start: 7000, duration: 5000, factor: 1.2 },
  { start: 13000, duration: Number.POSITIVE_INFINITY, factor: 1 },
];

export function getSnippetStageIndex(elapsedMs: number): number {
  let index = 0;
  for (let i = 0; i < SNIPPET_STAGES.length; i++) {
    if (elapsedMs >= SNIPPET_STAGES[i].start) index = i;
  }
  return index;
}

export function isSnippetAudible(elapsedMs: number): boolean {
  const stage = SNIPPET_STAGES[getSnippetStageIndex(elapsedMs)];
  return elapsedMs - stage.start < stage.duration;
}

export function multiplayerAllowed(mode: GameMode, multiplayer: 'solo' | 'duel' | 'turns'): boolean {
  if (multiplayer === 'solo') return true;
  if (mode === 'survival' || mode === 'marathon') return false;
  if (mode === 'complete' && multiplayer === 'duel') return false;
  return true;
}
