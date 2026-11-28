import {
  COUNTDOWN_START,
  DOUBLE_PENALTY,
  MAX_COMPLETE_ATTEMPTS,
  REVEAL_MS,
  SNIPPET_STAGES,
  SURVIVAL_LIVES,
  TIME_BONUS_MS,
  getBaseTimeLimit,
  getRoundTimeLimit,
  getSnippetStageIndex,
  isSnippetAudible,
  multiplayerAllowed,
} from '../../src/game/rules';
import type { Difficulty, GameMode, GameSettings, Multiplayer } from '../../src/types/game';

function settings(mode: GameMode, difficulty: Difficulty): GameSettings {
  return { mode, difficulty, questionsCount: 10, multiplayer: 'solo', playerNames: ['A'] };
}

describe('constantes de regras', () => {
  it('mantem os valores de balanceamento', () => {
    expect(REVEAL_MS).toBe(2000);
    expect(COUNTDOWN_START).toBe(3);
    expect(TIME_BONUS_MS).toBe(5000);
    expect(SURVIVAL_LIVES).toBe(3);
    expect(DOUBLE_PENALTY).toBe(100);
    expect(MAX_COMPLETE_ATTEMPTS).toBe(3);
  });
});

describe('getBaseTimeLimit', () => {
  it.each<[GameMode, Difficulty, number]>([
    ['classic', 'easy', 10000],
    ['classic', 'medium', 10000],
    ['classic', 'hard', 10000],
    ['artist', 'easy', 10000],
    ['artist', 'medium', 10000],
    ['artist', 'hard', 10000],
    ['complete', 'easy', 22000],
    ['complete', 'medium', 22000],
    ['complete', 'hard', 22000],
    ['snippets', 'easy', 24000],
    ['snippets', 'medium', 24000],
    ['snippets', 'hard', 24000],
    ['survival', 'easy', 10000],
    ['survival', 'medium', 10000],
    ['survival', 'hard', 10000],
    ['year', 'easy', 10000],
    ['year', 'hard', 10000],
    ['marathon', 'medium', 90000],
  ])('%s/%s => %i ms', (mode, difficulty, expected) => {
    expect(getBaseTimeLimit(mode, difficulty)).toBe(expected);
  });
});

describe('getRoundTimeLimit', () => {
  it('ignora acertos em modos que nao sao survival', () => {
    expect(getRoundTimeLimit(settings('classic', 'medium'), 0)).toBe(10000);
    expect(getRoundTimeLimit(settings('classic', 'medium'), 100)).toBe(10000);
    expect(getRoundTimeLimit(settings('snippets', 'hard'), 50)).toBe(24000);
  });

  it('em survival reduz 500ms a cada 5 acertos', () => {
    const s = settings('survival', 'easy');
    expect(getRoundTimeLimit(s, 0)).toBe(10000);
    expect(getRoundTimeLimit(s, 4)).toBe(10000);
    expect(getRoundTimeLimit(s, 5)).toBe(9500);
    expect(getRoundTimeLimit(s, 12)).toBe(9000);
  });

  it('em survival nunca desce abaixo do piso de 4000ms', () => {
    expect(getRoundTimeLimit(settings('survival', 'easy'), 1000)).toBe(4000);
    expect(getRoundTimeLimit(settings('survival', 'hard'), 200)).toBe(4000);
  });
});

describe('SNIPPET_STAGES / getSnippetStageIndex', () => {
  it('define 4 estagios com fatores decrescentes', () => {
    expect(SNIPPET_STAGES.map((s) => s.factor)).toEqual([2, 1.5, 1.2, 1]);
    expect(SNIPPET_STAGES[3].duration).toBe(Number.POSITIVE_INFINITY);
  });

  it.each([
    [0, 0],
    [2499, 0],
    [2500, 1],
    [6999, 1],
    [7000, 2],
    [12999, 2],
    [13000, 3],
    [999999, 3],
  ])('tempo decorrido %i ms => estagio %i', (elapsed, index) => {
    expect(getSnippetStageIndex(elapsed)).toBe(index);
  });

  it('retorna estagio 0 para tempo negativo', () => {
    expect(getSnippetStageIndex(-100)).toBe(0);
  });
});

describe('isSnippetAudible', () => {
  it.each([
    [0, true],
    [999, true],
    [1000, false],
    [2499, false],
    [2500, true],
    [5499, true],
    [5500, false],
    [6999, false],
    [7000, true],
    [11999, true],
    [12000, false],
    [12999, false],
    [13000, true],
    [999999, true],
  ])('em %i ms => audivel=%s', (elapsed, audible) => {
    expect(isSnippetAudible(elapsed)).toBe(audible);
  });
});

describe('multiplayerAllowed', () => {
  const modes: GameMode[] = ['classic', 'artist', 'complete', 'snippets', 'survival'];

  it('solo e permitido em todos os modos', () => {
    modes.forEach((m) => expect(multiplayerAllowed(m, 'solo')).toBe(true));
  });

  it('survival e maratona nao permitem duel nem turns', () => {
    expect(multiplayerAllowed('survival', 'duel')).toBe(false);
    expect(multiplayerAllowed('survival', 'turns')).toBe(false);
    expect(multiplayerAllowed('marathon', 'duel')).toBe(false);
    expect(multiplayerAllowed('marathon', 'turns')).toBe(false);
    expect(multiplayerAllowed('year', 'duel')).toBe(true);
  });

  it('complete nao permite duel mas permite turns', () => {
    expect(multiplayerAllowed('complete', 'duel')).toBe(false);
    expect(multiplayerAllowed('complete', 'turns')).toBe(true);
  });

  it.each<[GameMode, Multiplayer]>([
    ['classic', 'duel'],
    ['classic', 'turns'],
    ['artist', 'duel'],
    ['artist', 'turns'],
    ['snippets', 'duel'],
    ['snippets', 'turns'],
  ])('%s + %s e permitido', (mode, multiplayer) => {
    expect(multiplayerAllowed(mode, multiplayer)).toBe(true);
  });
});
