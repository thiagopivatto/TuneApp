import { ACHIEVEMENTS } from '../../src/game/achievements';
import { translations } from '../../src/i18n/translations';
import { makePlayer, makeProgress, makeSummary } from '../helpers/g1-fixtures';

function check(id: string, progress = makeProgress(), summary = makeSummary()): boolean {
  const def = ACHIEVEMENTS.find((a) => a.id === id);
  if (!def) throw new Error(`Conquista inexistente: ${id}`);
  return def.check({ progress, summary });
}

describe('catalogo de conquistas', () => {
  it('tem ids unicos e icones preenchidos', () => {
    const ids = ACHIEVEMENTS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(14);
    ACHIEVEMENTS.forEach((a) => expect(a.icon.length).toBeGreaterThan(0));
  });

  it('possui textos de nome e descricao nos tres idiomas', () => {
    for (const lang of ['en', 'pt', 'es'] as const) {
      const dict = translations[lang] as Record<string, string>;
      for (const a of ACHIEVEMENTS) {
        expect(dict[`ach_${a.id}`], `${lang}: ach_${a.id}`).toBeTruthy();
        expect(dict[`ach_${a.id}_desc`], `${lang}: ach_${a.id}_desc`).toBeTruthy();
      }
    }
  });

  it('nao libera nada em uma partida vazia com progresso zerado', () => {
    const unlocked = ACHIEVEMENTS.filter((a) =>
      a.check({ progress: makeProgress(), summary: makeSummary() })
    ).map((a) => a.id);
    expect(unlocked).toEqual([]);
  });
});

describe('conquistas baseadas no progresso', () => {
  it('first_game: ao menos 1 partida jogada', () => {
    expect(check('first_game', makeProgress({ gamesPlayed: 0 }))).toBe(false);
    expect(check('first_game', makeProgress({ gamesPlayed: 1 }))).toBe(true);
  });

  it('veteran: 10 partidas', () => {
    expect(check('veteran', makeProgress({ gamesPlayed: 9 }))).toBe(false);
    expect(check('veteran', makeProgress({ gamesPlayed: 10 }))).toBe(true);
  });

  it('duelist: ao menos 1 vitoria em duelo', () => {
    expect(check('duelist', makeProgress({ duelWins: 0 }))).toBe(false);
    expect(check('duelist', makeProgress({ duelWins: 1 }))).toBe(true);
  });

  it('explorer: 4 tipos de fonte diferentes', () => {
    expect(check('explorer', makeProgress({ sourceTypes: ['artist', 'genre', 'chart'] }))).toBe(false);
    expect(check('explorer', makeProgress({ sourceTypes: ['artist', 'genre', 'chart', 'decade'] }))).toBe(true);
  });

  it('versatile: 5 modos diferentes', () => {
    expect(check('versatile', makeProgress({ modesPlayed: ['classic', 'artist', 'complete', 'snippets'] }))).toBe(false);
    expect(
      check('versatile', makeProgress({ modesPlayed: ['classic', 'artist', 'complete', 'snippets', 'survival'] }))
    ).toBe(true);
  });

  it('level_5: nivel 5 de perfil (8000 pontos totais)', () => {
    expect(check('level_5', makeProgress({ totalScore: 7999 }))).toBe(false);
    expect(check('level_5', makeProgress({ totalScore: 8000 }))).toBe(true);
  });
});

describe('conquistas baseadas na partida', () => {
  it('combo5: algum jogador com melhor combo >= 5', () => {
    expect(check('combo5', undefined, makeSummary({ players: [makePlayer({ bestCombo: 4 })] }))).toBe(false);
    expect(check('combo5', undefined, makeSummary({ players: [makePlayer({ bestCombo: 5 })] }))).toBe(true);
    expect(
      check(
        'combo5',
        undefined,
        makeSummary({ players: [makePlayer({ bestCombo: 1 }), makePlayer({ id: 1, bestCombo: 7 })] })
      )
    ).toBe(true);
  });

  it('perfect: segue o flag da partida', () => {
    expect(check('perfect', undefined, makeSummary({ perfect: false }))).toBe(false);
    expect(check('perfect', undefined, makeSummary({ perfect: true }))).toBe(true);
  });

  it('speedster: resposta abaixo de 2000ms (nulo nao conta)', () => {
    expect(check('speedster', undefined, makeSummary({ players: [makePlayer({ fastestMs: null })] }))).toBe(false);
    expect(check('speedster', undefined, makeSummary({ players: [makePlayer({ fastestMs: 2000 })] }))).toBe(false);
    expect(check('speedster', undefined, makeSummary({ players: [makePlayer({ fastestMs: 1999 })] }))).toBe(true);
    expect(check('speedster', undefined, makeSummary({ players: [makePlayer({ fastestMs: 0 })] }))).toBe(true);
  });

  describe('survivor', () => {
    it('exige modo survival, solo e 20 acertos', () => {
      const solo = (correct: number, mode: 'survival' | 'classic') =>
        makeSummary({
          session: { settings: { mode, difficulty: 'medium', questionsCount: 10, multiplayer: 'solo', playerNames: ['A'] } },
          players: [makePlayer({ correct })],
        });
      expect(check('survivor', undefined, solo(20, 'survival'))).toBe(true);
      expect(check('survivor', undefined, solo(19, 'survival'))).toBe(false);
      expect(check('survivor', undefined, solo(30, 'classic'))).toBe(false);
    });

    it('nao libera em partidas multiplayer (sem jogador solo)', () => {
      const summary = makeSummary({
        session: {
          settings: { mode: 'survival', difficulty: 'medium', questionsCount: 10, multiplayer: 'turns', playerNames: ['A', 'B'] },
        },
        players: [makePlayer({ correct: 50 }), makePlayer({ id: 1, correct: 50 })],
      });
      expect(check('survivor', undefined, summary)).toBe(false);
    });

    it('nao libera quando solo mas sem jogadores no resumo', () => {
      const summary = makeSummary({
        session: { settings: { mode: 'survival', difficulty: 'medium', questionsCount: 10, multiplayer: 'solo', playerNames: [] } },
        players: [],
      });
      expect(check('survivor', undefined, summary)).toBe(false);
    });
  });

  describe('wordsmith e detective', () => {
    const withMode = (mode: 'complete' | 'snippets' | 'classic', correct: number) =>
      makeSummary({
        session: { settings: { mode, difficulty: 'medium', questionsCount: 10, multiplayer: 'solo', playerNames: ['A'] } },
        players: [makePlayer({ correct })],
      });

    it('wordsmith: modo complete com 5 acertos', () => {
      expect(check('wordsmith', undefined, withMode('complete', 5))).toBe(true);
      expect(check('wordsmith', undefined, withMode('complete', 4))).toBe(false);
      expect(check('wordsmith', undefined, withMode('classic', 9))).toBe(false);
    });

    it('detective: modo snippets com 5 acertos', () => {
      expect(check('detective', undefined, withMode('snippets', 5))).toBe(true);
      expect(check('detective', undefined, withMode('snippets', 4))).toBe(false);
      expect(check('detective', undefined, withMode('classic', 9))).toBe(false);
    });

    it('vale para qualquer jogador (inclusive multiplayer)', () => {
      const summary = makeSummary({
        session: { settings: { mode: 'complete', difficulty: 'medium', questionsCount: 10, multiplayer: 'turns', playerNames: ['A', 'B'] } },
        players: [makePlayer({ correct: 0 }), makePlayer({ id: 1, correct: 6 })],
      });
      expect(check('wordsmith', undefined, summary)).toBe(true);
    });
  });

  describe('hard_hero', () => {
    const hard = (difficulty: 'hard' | 'medium', answered: number, correct: number, multiplayer: 'solo' | 'duel' = 'solo') =>
      makeSummary({
        session: { settings: { mode: 'classic', difficulty, questionsCount: 10, multiplayer, playerNames: ['A'] } },
        players: [makePlayer({ answered, correct })],
      });

    it('exige dificuldade dificil, 5+ respostas e 80% de acerto', () => {
      expect(check('hard_hero', undefined, hard('hard', 5, 4))).toBe(true);
      expect(check('hard_hero', undefined, hard('hard', 10, 8))).toBe(true);
      expect(check('hard_hero', undefined, hard('hard', 10, 7))).toBe(false);
      expect(check('hard_hero', undefined, hard('hard', 4, 4))).toBe(false);
      expect(check('hard_hero', undefined, hard('medium', 10, 10))).toBe(false);
    });

    it('nao libera em duelo nem sem jogador', () => {
      expect(check('hard_hero', undefined, hard('hard', 10, 10, 'duel'))).toBe(false);
      const empty = makeSummary({
        session: { settings: { mode: 'classic', difficulty: 'hard', questionsCount: 10, multiplayer: 'solo', playerNames: [] } },
        players: [],
      });
      expect(check('hard_hero', undefined, empty)).toBe(false);
    });
  });

  describe('score_5000', () => {
    it('solo com 5000+ pontos', () => {
      expect(check('score_5000', undefined, makeSummary({ players: [makePlayer({ score: 5000 })] }))).toBe(true);
      expect(check('score_5000', undefined, makeSummary({ players: [makePlayer({ score: 4999 })] }))).toBe(false);
    });

    it('nao libera em multiplayer nem sem jogadores', () => {
      const duel = makeSummary({
        session: { settings: { mode: 'classic', difficulty: 'medium', questionsCount: 10, multiplayer: 'duel', playerNames: ['A', 'B'] } },
        players: [makePlayer({ score: 9000 }), makePlayer({ id: 1, score: 9000 })],
      });
      expect(check('score_5000', undefined, duel)).toBe(false);
      expect(check('score_5000', undefined, makeSummary({ players: [] }))).toBe(false);
    });
  });
});
