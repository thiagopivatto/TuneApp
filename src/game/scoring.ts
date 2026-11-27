import { Difficulty, GameMode } from '../types/game';
import { SNIPPET_STAGES } from './rules';

/** Multiplicador por sequencia de acertos (indice = acertos seguidos, incluindo o atual). */
export const COMBO_MULTIPLIERS = [1, 1, 1.5, 2, 3, 4, 5];
export const MAX_COMBO_STREAK = COMBO_MULTIPLIERS.length - 1;
export const PERFECT_BONUS = 500;

const DIFFICULTY_FACTOR: Record<Difficulty, number> = {
  easy: 0.8,
  medium: 1,
  hard: 1.4,
};

export function comboMultiplier(streak: number): number {
  const index = Math.max(0, Math.min(streak, MAX_COMBO_STREAK));
  return COMBO_MULTIPLIERS[index];
}

export interface ScoreInput {
  timeLeftMs: number;
  timeLimitMs: number;
  mode: GameMode;
  difficulty: Difficulty;
  stageIndex: number;
  /** Quantidade de acertos seguidos, contando o acerto atual. */
  streak: number;
  doubled: boolean;
  attemptsUsed: number;
}

export interface ScoreResult {
  points: number;
  multiplier: number;
}

export function scoreAnswer(input: ScoreInput): ScoreResult {
  const limit = input.timeLimitMs > 0 ? input.timeLimitMs : 1;
  const ratio = Math.max(0, Math.min(1, input.timeLeftMs / limit));
  const speedPoints = 100 + 200 * Math.pow(ratio, 1.6);

  let modeFactor = 1;
  if (input.mode === 'complete') modeFactor = 1.5;
  if (input.mode === 'snippets') {
    modeFactor = SNIPPET_STAGES[Math.min(input.stageIndex, SNIPPET_STAGES.length - 1)].factor;
  }

  const attemptsFactor = Math.max(0.25, 1 - 0.25 * input.attemptsUsed);
  const multiplier = comboMultiplier(input.streak);
  const doubleFactor = input.doubled ? 2 : 1;

  const points = Math.round(
    speedPoints * modeFactor * DIFFICULTY_FACTOR[input.difficulty] * attemptsFactor * multiplier * doubleFactor
  );

  return { points, multiplier };
}

export type ReactionKey =
  | 'reactFast'
  | 'reactAmazing'
  | 'reactGood'
  | 'reactWrong'
  | 'reactTimeUp';

export function reactionFor(
  correct: boolean,
  timedOut: boolean,
  timeLeftMs: number,
  timeLimitMs: number,
  streak: number
): ReactionKey {
  if (timedOut) return 'reactTimeUp';
  if (!correct) return 'reactWrong';
  if (streak >= MAX_COMBO_STREAK) return 'reactAmazing';
  const ratio = timeLimitMs > 0 ? timeLeftMs / timeLimitMs : 0;
  return ratio >= 0.75 ? 'reactFast' : 'reactGood';
}

export interface LevelInfo {
  level: number;
  currentXp: number;
  nextLevelXp: number;
  progress: number;
}

/** Nivel de perfil baseado na pontuacao total acumulada. */
export function levelFromScore(totalScore: number): LevelInfo {
  const stepXp = 2000;
  const level = Math.floor(totalScore / stepXp) + 1;
  const currentXp = totalScore % stepXp;
  return {
    level,
    currentXp,
    nextLevelXp: stepXp,
    progress: currentXp / stepXp,
  };
}
