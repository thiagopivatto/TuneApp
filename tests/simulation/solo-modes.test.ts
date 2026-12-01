// Simulacao de uma partida solo completa em CADA modo, do contador regressivo ao historico e ao cartao
// de compartilhar. Usa o reducer real, sem interface: o que cada jogada faz com pontos, vidas e tempo.
import { createInitialState, gameReducer, type GameState } from '../../src/game/gameReducer';
import { buildHistoryEntry } from '../../src/game/historyEntry';
import { PERFECT_BONUS, scoreAnswer } from '../../src/game/scoring';
import { buildShareCard } from '../../src/game/shareImage';
import { buildSummary } from '../../src/game/summary';
import { GAME_MODES, type GameMode, type QuestionKind } from '../../src/types/game';
import { translations, type TranslationKey } from '../../src/i18n/translations';
import { makeQuestion, makeSession, makeSettings } from '../helpers/g1-fixtures';

const t = (key: TranslationKey) => translations.en[key] as string;

interface Play {
  correct: boolean;
  /** Tempo que ainda restava quando respondeu (ms). */
  timeLeftMs?: number;
  stageIndex?: number;
}

const KIND: Partial<Record<GameMode, QuestionKind>> = { artist: 'artist', year: 'year' };

function start(mode: GameMode, count: number, extra: Parameters<typeof makeSettings>[0] = {}) {
  const settings = makeSettings({ mode, questionsCount: count, ...extra });
  const questions = Array.from({ length: count }, (_, i) => makeQuestion(`q${i}`, KIND[mode] ?? 'title'));
  let state = createInitialState(settings, questions, []);
  for (let i = 0; i < 3; i++) state = gameReducer(state, { type: 'COUNTDOWN_TICK' });
  state = gameReducer(state, { type: 'START_QUESTIONS' });
  return { settings, questions, state };
}

function answer(state: GameState, play: Play): GameState {
  const limit = state.roundLimitMs + state.bonusMs;
  const timeLeftMs = play.timeLeftMs ?? Math.round(limit / 2);
  return gameReducer(state, {
    type: 'ANSWER',
    playerId: 0,
    answer: play.correct ? 'ok' : 'errado',
    correct: play.correct,
    timeLeftMs,
    elapsedMs: limit - timeLeftMs,
    stageIndex: play.stageIndex ?? 0,
    attemptsUsed: 0,
  });
}

/** Joga as rodadas em ordem: responde, mostra o resultado e avanca. */
function playAll(state: GameState, plays: Play[]): GameState {
  let current = state;
  for (const play of plays) {
    if (current.phase !== 'question') break;
    current = answer(current, play);
    expect(current.phase).toBe('reveal');
    current = gameReducer(current, { type: 'NEXT' });
  }
  return current;
}

function finish(state: GameState, mode: GameMode, count: number) {
  expect(state.phase).toBe('finished');
  const settings = makeSettings({ mode, questionsCount: count });
  const session = makeSession({ settings, label: `Simulacao ${mode}`, questions: state.questions });
  const summary = buildSummary(state, session);
  const entry = buildHistoryEntry(summary, 1_700_000_000_000);
  const card = buildShareCard({ summary, headline: t('gameOver'), t, footer: 'tune.test' });
  return { summary, entry, card };
}

describe('simulacao: uma partida solo em cada modo', () => {
  it('cobre todos os modos da lista do app', () => {
    expect(GAME_MODES).toEqual(['classic', 'artist', 'year', 'survival', 'snippets', 'marathon']);
  });

  it('classico: 5 acertos seguidos, pontos iguais a cada rodada (sem bonus de sequencia) e bonus de perfeita', () => {
    const { state, settings } = start('classic', 5);
    const limit = state.roundLimitMs;
    const expected = scoreAnswer({
      timeLeftMs: limit / 2,
      timeLimitMs: limit,
      mode: 'classic',
      difficulty: settings.difficulty,
      stageIndex: 0,
      doubled: false,
      attemptsUsed: 0,
    }).points;

    const end = playAll(state, Array.from({ length: 5 }, () => ({ correct: true })));
    const { summary, entry, card } = finish(end, 'classic', 5);

    const points = summary.history.map((round) => round.answers[0].points);
    expect(points).toEqual([expected, expected, expected, expected, expected]);
    expect(summary.history.every((round) => round.answers[0].multiplier === 1)).toBe(true);
    expect(summary.perfect).toBe(true);
    expect(summary.perfectBonus).toBe(PERFECT_BONUS);
    expect(summary.players[0].score).toBe(expected * 5 + PERFECT_BONUS);
    expect(summary.players[0].bestCombo).toBe(5);

    expect(entry.kind).toBe('solo');
    expect(entry.mode).toBe('classic');
    expect(entry.total).toBe(5);
    expect(entry.correct).toBe(5);
    expect(entry.accuracy).toBe(100);
    expect(entry.perfect).toBe(true);
    expect(entry.rounds).toHaveLength(5);

    expect(card.score).toBe(String(expected * 5 + PERFECT_BONUS));
    expect(card.songs.every((song) => song.mark === 'hit')).toBe(true);
  });

  it('responder mais rapido vale mais; errar nao pontua e zera a sequencia', () => {
    const { state } = start('classic', 3);
    const end = playAll(state, [
      { correct: true, timeLeftMs: state.roundLimitMs * 0.9 },
      { correct: false },
      { correct: true, timeLeftMs: state.roundLimitMs * 0.1 },
    ]);
    const { summary } = finish(end, 'classic', 3);
    const [fast, wrong, slow] = summary.history.map((round) => round.answers[0].points);
    expect(fast).toBeGreaterThan(slow);
    expect(wrong).toBe(0);
    expect(slow).toBeGreaterThan(0);
    expect(summary.perfect).toBe(false);
    expect(summary.players[0].bestCombo).toBe(1);
  });

  it.each(['artist', 'year'] as const)('%s: partida mista fecha com historico, precisao e cartao coerentes', (mode) => {
    const { state } = start(mode, 5);
    const end = playAll(state, [
      { correct: true },
      { correct: false },
      { correct: true },
      { correct: true },
      { correct: false },
    ]);
    const { summary, entry, card } = finish(end, mode, 5);
    expect(summary.history.map((round) => round.question.kind)).toEqual(Array(5).fill(KIND[mode]));
    expect(entry.accuracy).toBe(60);
    expect(entry.correct).toBe(3);
    expect(card.stats.map((stat) => stat.value).slice(0, 2)).toEqual(['3/5', '60%']);
    expect(card.songs.map((song) => song.mark)).toEqual(['hit', 'miss', 'hit', 'hit', 'miss']);
  });

  it('sobrevivencia: termina quando as 3 vidas acabam, mesmo com perguntas sobrando', () => {
    const { state } = start('survival', 20);
    expect(state.players[0].lives).toBe(3);
    const end = playAll(state, [
      { correct: true },
      { correct: false },
      { correct: true },
      { correct: false },
      { correct: false },
      { correct: true },
    ]);
    expect(end.phase).toBe('finished');
    const { summary, entry } = finish(end, 'survival', 20);
    expect(summary.totalQuestions).toBe(5);
    expect(summary.players[0].lives).toBe(0);
    expect(summary.perfect).toBe(false);
    expect(entry.total).toBe(5);
    expect(entry.correct).toBe(2);
  });

  it('trechos crescentes: acertar com menos trecho vale mais que acertar com o trecho completo', () => {
    const { state } = start('snippets', 3, { difficulty: 'medium' });
    const end = playAll(state, [
      { correct: true, stageIndex: 0 },
      { correct: true, stageIndex: 2 },
      { correct: true, stageIndex: 3 },
    ]);
    const { summary } = finish(end, 'snippets', 3);
    const [first, middle, last] = summary.history.map((round) => round.answers[0].points);
    expect(first).toBeGreaterThan(middle);
    expect(middle).toBeGreaterThan(last);
  });

  it('maratona: o relogio acaba e a partida fecha sozinha', () => {
    const { state } = start('marathon', 60, { marathonMs: 20_000 });
    expect(state.roundLimitMs).toBe(20_000);
    let current = state;
    let guard = 0;
    while (current.phase !== 'finished' && guard++ < 60) {
      if (current.phase === 'question') current = answer(current, { correct: true, timeLeftMs: current.roundLimitMs - 3000 });
      else if (current.phase === 'reveal') current = gameReducer(current, { type: 'NEXT' });
      else break;
    }
    expect(current.phase).toBe('finished');
    const { summary, entry } = finish(current, 'marathon', 60);
    expect(summary.totalQuestions).toBeGreaterThan(1);
    expect(summary.totalQuestions).toBeLessThan(60);
    expect(summary.perfect).toBe(false);
    expect(entry.mode).toBe('marathon');
  });

  it('tempo esgotado vira rodada perdida no historico e no cartao', () => {
    const { state } = start('classic', 2);
    let current = gameReducer(state, { type: 'TIMEOUT' });
    expect(current.phase).toBe('reveal');
    current = gameReducer(current, { type: 'NEXT' });
    current = answer(current, { correct: true });
    current = gameReducer(current, { type: 'NEXT' });
    const { entry, card } = finish(current, 'classic', 2);
    expect(entry.rounds[0].timedOut).toBe(true);
    expect(card.songs.map((song) => song.mark)).toEqual(['timeout', 'hit']);
  });
});
