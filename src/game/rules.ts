import { Difficulty, GameMode, GameSettings } from '../types/game';

export const REVEAL_MS = 4500;
export const COUNTDOWN_START = 3;
export const TIME_BONUS_MS = 5000;
export const SURVIVAL_LIVES = 3;
export const DOUBLE_PENALTY = 100;
export const MAX_COMPLETE_ATTEMPTS = 3;

const BASE_LIMITS: Record<GameMode, Record<Difficulty, number>> = {
  classic: { easy: 15000, medium: 10000, hard: 5000 },
  artist: { easy: 15000, medium: 10000, hard: 6000 },
  complete: { easy: 30000, medium: 22000, hard: 15000 },
  snippets: { easy: 28000, medium: 24000, hard: 19000 },
  survival: { easy: 15000, medium: 10000, hard: 6000 },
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
  if (mode === 'survival') return false;
  if (mode === 'complete' && multiplayer === 'duel') return false;
  return true;
}
