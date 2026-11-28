import { GameSettings, POWER_UP_TYPES, PowerUpType, Question } from '../types/game';
import { PERFECT_BONUS, ReactionKey, reactionFor, scoreAnswer } from './scoring';
import {
  COUNTDOWN_START,
  DOUBLE_PENALTY,
  MARATHON_MIN_ROUND_MS,
  MARATHON_MS,
  REVEAL_MS,
  SURVIVAL_LIVES,
  TIME_BONUS_MS,
  getRoundTimeLimit,
} from './rules';

export type GamePhase = 'countdown' | 'question' | 'reveal' | 'finished';

export interface PlayerState {
  id: number;
  name: string;
  score: number;
  combo: number;
  bestCombo: number;
  correct: number;
  wrong: number;
  answered: number;
  lives: number;
  powerUps: Record<PowerUpType, number>;
  doubleNext: boolean;
  fastestMs: number | null;
}

export interface RoundAnswer {
  playerId: number;
  answer: string | null;
  correct: boolean;
  timedOut: boolean;
  points: number;
  multiplier: number;
  timeLeftMs: number;
  elapsedMs: number;
}

export interface RoundRecord {
  question: Question;
  answers: RoundAnswer[];
}

export interface LastResult {
  id: number;
  playerId: number;
  correct: boolean;
  timedOut: boolean;
  points: number;
  multiplier: number;
  combo: number;
  reaction: ReactionKey;
}

export interface GameState {
  phase: GamePhase;
  settings: GameSettings;
  countdown: number;
  questions: Question[];
  spares: Question[];
  index: number;
  roundKey: string;
  skipCount: number;
  roundLimitMs: number;
  /** Tempo que ainda resta na maratona. Nos outros modos fica em zero. */
  marathonLeftMs: number;
  bonusMs: number;
  activePlayer: number;
  players: PlayerState[];
  answers: RoundAnswer[];
  history: RoundRecord[];
  eliminated: string[];
  lastResult: LastResult | null;
  resultSeq: number;
  perfect: boolean;
  perfectBonus: number;
}

export type GameAction =
  | { type: 'COUNTDOWN_TICK' }
  | { type: 'START_QUESTIONS' }
  | {
      type: 'ANSWER';
      playerId: number;
      answer: string;
      correct: boolean;
      timeLeftMs: number;
      elapsedMs: number;
      stageIndex: number;
      attemptsUsed: number;
    }
  | { type: 'TIMEOUT' }
  | { type: 'NEXT' }
  | { type: 'POWER_UP'; playerId: number; powerUp: PowerUpType; eliminate?: string[] }
  | { type: 'SKIP_BROKEN' };

function emptyPowerUps(count: number): Record<PowerUpType, number> {
  return { fifty: count, skip: count, time: count, double: count };
}

export function createInitialState(
  settings: GameSettings,
  questions: Question[],
  spares: Question[]
): GameState {
  const marathonBudget = settings.mode === 'marathon' ? settings.marathonMs ?? MARATHON_MS : 0;
  const powerUpCount = settings.multiplayer === 'duel' ? 0 : 1;
  const players: PlayerState[] = settings.playerNames.map((name, id) => ({
    id,
    name,
    score: 0,
    combo: 0,
    bestCombo: 0,
    correct: 0,
    wrong: 0,
    answered: 0,
    lives: settings.mode === 'survival' ? SURVIVAL_LIVES : 0,
    powerUps: emptyPowerUps(powerUpCount),
    doubleNext: false,
    fastestMs: null,
  }));

  return {
    phase: 'countdown',
    settings,
    countdown: COUNTDOWN_START,
    questions,
    spares,
    index: 0,
    roundKey: '0',
    skipCount: 0,
    roundLimitMs: settings.mode === 'marathon' ? marathonBudget : getRoundTimeLimit(settings, 0),
    marathonLeftMs: marathonBudget,
    bonusMs: 0,
    activePlayer: 0,
    players,
    answers: [],
    history: [],
    eliminated: [],
    lastResult: null,
    resultSeq: 0,
    perfect: false,
    perfectBonus: 0,
  };
}

function spendMarathon(state: GameState, elapsedMs: number): number {
  if (state.settings.mode !== 'marathon') return state.marathonLeftMs;
  return Math.max(0, state.marathonLeftMs - elapsedMs);
}

function updatePlayer(players: PlayerState[], id: number, next: PlayerState): PlayerState[] {
  return players.map((p) => (p.id === id ? next : p));
}

function grantPowerUp(powerUps: Record<PowerUpType, number>, tier: number): Record<PowerUpType, number> {
  const type = POWER_UP_TYPES[tier % POWER_UP_TYPES.length];
  return { ...powerUps, [type]: powerUps[type] + 1 };
}

function finishGame(state: GameState): GameState {
  const isSolo = state.settings.multiplayer === 'solo';
  const perfect =
    isSolo &&
    state.settings.mode !== 'survival' &&
    state.settings.mode !== 'marathon' &&
    state.history.length >= 5 &&
    state.players[0].wrong === 0;

  const players = perfect
    ? updatePlayer(state.players, 0, {
        ...state.players[0],
        score: state.players[0].score + PERFECT_BONUS,
      })
    : state.players;

  return {
    ...state,
    phase: 'finished',
    players,
    perfect,
    perfectBonus: perfect ? PERFECT_BONUS : 0,
  };
}

function replaceWithSpare(state: GameState, consumePowerUp?: { playerId: number }): GameState {
  const [next, ...rest] = state.spares;
  if (!next) return state;

  const skipCount = state.skipCount + 1;
  const players = consumePowerUp
    ? updatePlayer(state.players, consumePowerUp.playerId, {
        ...state.players[consumePowerUp.playerId],
        powerUps: {
          ...state.players[consumePowerUp.playerId].powerUps,
          skip: state.players[consumePowerUp.playerId].powerUps.skip - 1,
        },
      })
    : state.players;

  return {
    ...state,
    players,
    questions: state.questions.map((q, i) => (i === state.index ? { ...next, id: q.id } : q)),
    spares: rest,
    roundKey: `${state.index}-s${skipCount}`,
    skipCount,
    answers: [],
    eliminated: [],
    bonusMs: 0,
  };
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'COUNTDOWN_TICK': {
      if (state.phase !== 'countdown') return state;
      return { ...state, countdown: Math.max(0, state.countdown - 1) };
    }

    case 'START_QUESTIONS': {
      if (state.phase !== 'countdown') return state;
      return { ...state, phase: 'question' };
    }

    case 'ANSWER': {
      if (state.phase !== 'question') return state;
      if (state.answers.some((a) => a.playerId === action.playerId)) return state;
      if (state.settings.multiplayer === 'turns' && action.playerId !== state.activePlayer) return state;

      const player = state.players[action.playerId];
      if (!player) return state;

      const limit = state.roundLimitMs + state.bonusMs;
      const streak = action.correct ? player.combo + 1 : 0;
      const scored = action.correct
        ? scoreAnswer({
            timeLeftMs: action.timeLeftMs,
            timeLimitMs: limit,
            mode: state.settings.mode,
            difficulty: state.settings.difficulty,
            stageIndex: action.stageIndex,
            streak,
            doubled: player.doubleNext,
            attemptsUsed: action.attemptsUsed,
          })
        : { points: 0, multiplier: 1 };

      const penalty = !action.correct && player.doubleNext ? DOUBLE_PENALTY : 0;

      let lives = player.lives;
      let powerUps = player.powerUps;
      if (state.settings.mode === 'survival' && !action.correct) {
        lives = Math.max(0, lives - 1);
      }
      if (state.settings.mode === 'survival' && action.correct) {
        if (streak % 10 === 0) lives += 1;
        const totalCorrect = player.correct + 1;
        if (totalCorrect % 5 === 0) powerUps = grantPowerUp(powerUps, totalCorrect / 5 - 1);
      }

      const updated: PlayerState = {
        ...player,
        score: Math.max(0, player.score + scored.points - penalty),
        combo: streak,
        bestCombo: Math.max(player.bestCombo, streak),
        correct: player.correct + (action.correct ? 1 : 0),
        wrong: player.wrong + (action.correct ? 0 : 1),
        answered: player.answered + 1,
        lives,
        powerUps,
        doubleNext: false,
        fastestMs:
          action.correct && (player.fastestMs === null || action.elapsedMs < player.fastestMs)
            ? action.elapsedMs
            : player.fastestMs,
      };

      const answer: RoundAnswer = {
        playerId: action.playerId,
        answer: action.answer,
        correct: action.correct,
        timedOut: false,
        points: scored.points,
        multiplier: scored.multiplier,
        timeLeftMs: action.timeLeftMs,
        elapsedMs: action.elapsedMs,
      };

      const answers = [...state.answers, answer];
      let players = updatePlayer(state.players, action.playerId, updated);

      const duel = state.settings.multiplayer === 'duel';
      const roundOver = action.correct || !duel || answers.length >= players.length;

      if (roundOver && duel) {
        // Quem nao acertou a rodada perde o combo.
        players = players.map((p) =>
          answers.some((a) => a.playerId === p.id && a.correct) ? p : { ...p, combo: 0 }
        );
      }

      return {
        ...state,
        players,
        answers,
        marathonLeftMs: spendMarathon(state, action.elapsedMs),
        phase: roundOver ? 'reveal' : 'question',
        resultSeq: state.resultSeq + 1,
        lastResult: {
          id: state.resultSeq + 1,
          playerId: action.playerId,
          correct: action.correct,
          timedOut: false,
          points: scored.points,
          multiplier: scored.multiplier,
          combo: streak,
          reaction: reactionFor(action.correct, false, action.timeLeftMs, limit, streak),
        },
      };
    }

    case 'TIMEOUT': {
      if (state.phase !== 'question') return state;
      const limit = state.roundLimitMs + state.bonusMs;
      const waiting = state.players.filter(
        (p) =>
          !state.answers.some((a) => a.playerId === p.id) &&
          (state.settings.multiplayer !== 'turns' || p.id === state.activePlayer)
      );

      let players = state.players;
      const answers = [...state.answers];

      for (const p of waiting) {
        const current = players[p.id];
        const penalty = current.doubleNext ? DOUBLE_PENALTY : 0;
        players = updatePlayer(players, p.id, {
          ...current,
          score: Math.max(0, current.score - penalty),
          combo: 0,
          wrong: current.wrong + 1,
          answered: current.answered + 1,
          lives: state.settings.mode === 'survival' ? Math.max(0, current.lives - 1) : current.lives,
          doubleNext: false,
        });
        answers.push({
          playerId: p.id,
          answer: null,
          correct: false,
          timedOut: true,
          points: 0,
          multiplier: 1,
          timeLeftMs: 0,
          elapsedMs: limit,
        });
      }

      const first = waiting[0];
      return {
        ...state,
        players,
        answers,
        marathonLeftMs: state.settings.mode === 'marathon' ? 0 : state.marathonLeftMs,
        phase: 'reveal',
        resultSeq: state.resultSeq + 1,
        lastResult: first
          ? {
              id: state.resultSeq + 1,
              playerId: first.id,
              correct: false,
              timedOut: true,
              points: 0,
              multiplier: 1,
              combo: 0,
              reaction: 'reactTimeUp',
            }
          : state.lastResult,
      };
    }

    case 'NEXT': {
      if (state.phase !== 'reveal') return state;

      const history: RoundRecord[] = [
        ...state.history,
        { question: state.questions[state.index], answers: state.answers },
      ];
      const marathonLeftMs = spendMarathon(state, state.settings.mode === 'marathon' ? REVEAL_MS : 0);
      const timeOver = state.settings.mode === 'marathon' && marathonLeftMs < MARATHON_MIN_ROUND_MS;
      const survivalOver = state.settings.mode === 'survival' && state.players.some((p) => p.lives <= 0);
      const lastQuestion = state.index + 1 >= state.questions.length;

      if (survivalOver || timeOver || lastQuestion) {
        return finishGame({ ...state, history, marathonLeftMs });
      }

      const index = state.index + 1;
      return {
        ...state,
        history,
        marathonLeftMs,
        phase: 'question',
        index,
        roundKey: `${index}`,
        skipCount: 0,
        answers: [],
        eliminated: [],
        bonusMs: 0,
        activePlayer: state.settings.multiplayer === 'turns' ? index % state.players.length : 0,
        roundLimitMs:
          state.settings.mode === 'marathon'
            ? marathonLeftMs
            : getRoundTimeLimit(state.settings, state.players[0].correct),
      };
    }

    case 'POWER_UP': {
      if (state.phase !== 'question') return state;
      if (state.settings.multiplayer === 'duel') return state;
      if (state.answers.length > 0) return state;
      if (state.settings.multiplayer === 'turns' && action.playerId !== state.activePlayer) return state;

      const player = state.players[action.playerId];
      if (!player || player.powerUps[action.powerUp] <= 0) return state;

      const question = state.questions[state.index];

      switch (action.powerUp) {
        case 'fifty': {
          if (question.kind === 'complete' || state.eliminated.length > 0) return state;
          if (!action.eliminate || action.eliminate.length === 0) return state;
          return {
            ...state,
            eliminated: action.eliminate,
            players: updatePlayer(state.players, player.id, {
              ...player,
              powerUps: { ...player.powerUps, fifty: player.powerUps.fifty - 1 },
            }),
          };
        }
        case 'skip': {
          if (state.spares.length === 0) return state;
          return replaceWithSpare(state, { playerId: player.id });
        }
        case 'time': {
          return {
            ...state,
            bonusMs: state.bonusMs + TIME_BONUS_MS,
            marathonLeftMs:
              state.settings.mode === 'marathon' ? state.marathonLeftMs + TIME_BONUS_MS : state.marathonLeftMs,
            players: updatePlayer(state.players, player.id, {
              ...player,
              powerUps: { ...player.powerUps, time: player.powerUps.time - 1 },
            }),
          };
        }
        case 'double': {
          if (player.doubleNext) return state;
          return {
            ...state,
            players: updatePlayer(state.players, player.id, {
              ...player,
              doubleNext: true,
              powerUps: { ...player.powerUps, double: player.powerUps.double - 1 },
            }),
          };
        }
        default:
          return state;
      }
    }

    case 'SKIP_BROKEN': {
      if (state.phase !== 'question') return state;
      if (state.spares.length > 0) return replaceWithSpare(state);
      return gameReducer(state, { type: 'TIMEOUT' });
    }

    default:
      return state;
  }
}
