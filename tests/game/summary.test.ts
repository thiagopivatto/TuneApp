import { buildSummary } from '../../src/game/summary';
import { createInitialState, GameState } from '../../src/game/gameReducer';
import { makePlayer, makeQuestion, makeSession, makeSettings } from '../helpers/g1-fixtures';
import type { TrackDetails } from '../../src/types/game';

function stateWith(overrides: Partial<GameState>): GameState {
  const settings = makeSettings();
  return { ...createInitialState(settings, [makeQuestion('q0')], []), ...overrides };
}

describe('buildSummary', () => {
  it('copia jogadores, historico, perfeito e bonus do estado', () => {
    const history = [{ question: makeQuestion('q0'), answers: [] }];
    const state = stateWith({
      players: [makePlayer({ score: 700 })],
      history,
      perfect: true,
      perfectBonus: 500,
    });
    const session = makeSession();

    const summary = buildSummary(state, session);

    expect(summary.session).toBe(session);
    expect(summary.players).toBe(state.players);
    expect(summary.history).toBe(history);
    expect(summary.perfect).toBe(true);
    expect(summary.perfectBonus).toBe(500);
    expect(summary.totalQuestions).toBe(1);
  });

  it('usa objeto vazio como details por padrao e repassa o details informado', () => {
    const state = stateWith({});
    expect(buildSummary(state, makeSession()).details).toEqual({});

    const details: Record<string, TrackDetails> = { q0: { year: 1999, albumTitle: 'X' } };
    expect(buildSummary(state, makeSession(), details).details).toBe(details);
  });

  it('partida solo nao tem vencedor', () => {
    const state = stateWith({ players: [makePlayer({ score: 999 })] });
    expect(buildSummary(state, makeSession()).winnerId).toBeNull();
  });

  it('o jogador de maior pontuacao vence (jogador 0)', () => {
    const state = stateWith({
      players: [makePlayer({ id: 0, score: 300 }), makePlayer({ id: 1, name: 'Bob', score: 100 })],
    });
    expect(buildSummary(state, makeSession()).winnerId).toBe(0);
  });

  it('o jogador de maior pontuacao vence (jogador 1)', () => {
    const state = stateWith({
      players: [makePlayer({ id: 0, score: 100 }), makePlayer({ id: 1, name: 'Bob', score: 300 })],
    });
    expect(buildSummary(state, makeSession()).winnerId).toBe(1);
  });

  it('empate resulta em winnerId nulo', () => {
    const state = stateWith({
      players: [makePlayer({ id: 0, score: 200 }), makePlayer({ id: 1, name: 'Bob', score: 200 })],
    });
    expect(buildSummary(state, makeSession()).winnerId).toBeNull();
  });

  it('totalQuestions reflete o tamanho do historico (0 quando vazio)', () => {
    expect(buildSummary(stateWith({ history: [] }), makeSession()).totalQuestions).toBe(0);
  });
});
