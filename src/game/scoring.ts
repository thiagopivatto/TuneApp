import { Difficulty, GameMode } from '../types/game';

/**
 * Sequencia de acertos em que a reacao "imparavel" aparece. A sequencia e so estatistica
 * (conquistas e efeitos): NAO multiplica pontos.
 */
export const MAX_COMBO_STREAK = 6;
/** Removido para manter a escala exata de 100 pontos por pergunta (10/10 em 0.00s = 1000). */
export const PERFECT_BONUS = 0;

export interface ScoreInput {
  timeLeftMs: number;
  timeLimitMs: number;
  mode: GameMode;
  difficulty: Difficulty;
  stageIndex: number;
  doubled: boolean;
  attemptsUsed: number;
}

export interface ScoreResult {
  points: number;
  /** Fica em 1: o multiplicador por sequencia foi removido. Mantido para o historico antigo. */
  multiplier: number;
}

/**
 * Pontos proporcionais ao tempo restante (escala linear de 0 a 100 por pergunta):
 * em uma rodada de 10s, 0.00s = 100 pts (10 perguntas = 1000 pts),
 * 1.00s = 90 pts (900 pts), 2.00s = 80 pts (800 pts), e assim por diante.
 */
export function scoreAnswer(input: ScoreInput): ScoreResult {
  const limit = input.timeLimitMs > 0 ? input.timeLimitMs : 1;
  const ratio = Math.max(0, Math.min(1, input.timeLeftMs / limit));
  const basePoints = 100 * ratio;

  const attemptsFactor = Math.max(0.25, 1 - 0.25 * input.attemptsUsed);
  const doubleFactor = input.doubled ? 2 : 1;

  const points = Math.round(basePoints * attemptsFactor * doubleFactor);

  return { points, multiplier: 1 };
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
