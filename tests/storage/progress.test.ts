import {
  Progress,
  RankEntry,
  addRecent,
  bestKey,
  createEmptyProgress,
  getRecents,
  loadProgress,
  recordGame,
  resetProgress,
} from '../../src/storage/progress';
import { levelFromScore } from '../../src/game/scoring';
import type { GameSettings } from '../../src/types/game';
import { makePlayer, makeProgress, makeSettings, makeSource, makeSummary } from '../helpers/g1-fixtures';

const STORAGE_KEY = 'tuneapp.progress.v1';

function stored(): Progress {
  return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Progress;
}

function seed(progress: Partial<Progress>): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...createEmptyProgress(), ...progress }));
}

function soloSummary(
  player: Parameters<typeof makePlayer>[0] = {},
  settings: Partial<GameSettings> = {},
  extra: Parameters<typeof makeSummary>[0] = {}
) {
  return makeSummary({
    session: { settings: makeSettings(settings), label: 'Rock' },
    players: [makePlayer(player)],
    ...extra,
  });
}

function entry(score: number, date: number): RankEntry {
  return { score, mode: 'classic', difficulty: 'medium', sourceName: 'x', correct: 1, total: 1, date };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('createEmptyProgress / bestKey', () => {
  it('cria progresso zerado e independente a cada chamada', () => {
    const a = createEmptyProgress();
    expect(a).toEqual({
      totalScore: 0,
      gamesPlayed: 0,
      totalCorrect: 0,
      totalAnswered: 0,
      bestCombo: 0,
      fastestMs: null,
      perfectGames: 0,
      duelWins: 0,
      bestScores: {},
      ranking: [],
      achievements: [],
      modesPlayed: [],
      sourceTypes: [],
      recents: [],
    });
    a.ranking.push(entry(1, 1));
    expect(createEmptyProgress().ranking).toEqual([]);
  });

  it('monta a chave de recorde como modo:dificuldade', () => {
    expect(bestKey('classic', 'hard')).toBe('classic:hard');
    expect(bestKey('survival', 'easy')).toBe('survival:easy');
  });
});

describe('loadProgress', () => {
  it('retorna progresso vazio quando nada foi salvo', () => {
    expect(loadProgress()).toEqual(createEmptyProgress());
  });

  it('retorna progresso vazio com JSON corrompido', () => {
    localStorage.setItem(STORAGE_KEY, '{nao e json');
    expect(loadProgress()).toEqual(createEmptyProgress());
  });

  it('retorna progresso vazio quando o localStorage lanca erro', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    expect(loadProgress()).toEqual(createEmptyProgress());
  });

  it('completa campos ausentes com os valores padrao (migracao de schema)', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ totalScore: 1234, gamesPlayed: 3 }));
    expect(loadProgress()).toEqual({ ...createEmptyProgress(), totalScore: 1234, gamesPlayed: 3 });
  });

  it('preserva todos os campos salvos', () => {
    const saved = makeProgress({
      totalScore: 10,
      fastestMs: 1500,
      bestScores: { 'classic:easy': 99 },
      achievements: ['first_game'],
      recents: [makeSource()],
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    expect(loadProgress()).toEqual(saved);
  });

  it('JSON "null" e tratado como vazio', () => {
    localStorage.setItem(STORAGE_KEY, 'null');
    expect(loadProgress()).toEqual(createEmptyProgress());
  });
});

describe('resetProgress', () => {
  it('apaga o progresso persistido e retorna o estado vazio', () => {
    seed({ totalScore: 500, gamesPlayed: 4 });
    const result = resetProgress();
    expect(result).toEqual(createEmptyProgress());
    expect(stored()).toEqual(createEmptyProgress());
    expect(loadProgress().totalScore).toBe(0);
  });

  it('nao falha se o armazenamento estiver indisponivel', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('cota excedida');
    });
    expect(resetProgress()).toEqual(createEmptyProgress());
  });
});

describe('recentes (getRecents / addRecent)', () => {
  it('comeca vazio', () => {
    expect(getRecents()).toEqual([]);
  });

  it('adiciona no inicio e persiste', () => {
    const a = makeSource({ id: 'a', name: 'A' });
    const b = makeSource({ id: 'b', name: 'B' });
    addRecent(a);
    addRecent(b);
    expect(getRecents().map((s) => s.id)).toEqual(['b', 'a']);
    expect(stored().recents).toHaveLength(2);
  });

  it('remove duplicatas (mesmo tipo e id) movendo para o topo com os dados atualizados', () => {
    addRecent(makeSource({ id: 'a', name: 'Antigo' }));
    addRecent(makeSource({ id: 'b' }));
    addRecent(makeSource({ id: 'a', name: 'Novo' }));
    const recents = getRecents();
    expect(recents.map((s) => s.id)).toEqual(['a', 'b']);
    expect(recents[0].name).toBe('Novo');
  });

  it('considera o tipo: mesmo id com tipos diferentes sao fontes distintas', () => {
    addRecent(makeSource({ id: '1', type: 'artist' }));
    addRecent(makeSource({ id: '1', type: 'playlist' }));
    expect(getRecents().map((s) => s.type)).toEqual(['playlist', 'artist']);
  });

  it('mantem no maximo 6 itens descartando os mais antigos', () => {
    for (let i = 0; i < 8; i++) addRecent(makeSource({ id: String(i) }));
    const ids = getRecents().map((s) => s.id);
    expect(ids).toEqual(['7', '6', '5', '4', '3', '2']);
  });

  it('preserva o restante do progresso ao adicionar', () => {
    seed({ totalScore: 777 });
    addRecent(makeSource());
    expect(stored().totalScore).toBe(777);
  });

  it('nao falha se o armazenamento estiver indisponivel', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('cota excedida');
    });
    expect(() => addRecent(makeSource())).not.toThrow();
  });
});

describe('recordGame - partida solo', () => {
  beforeEach(() => {
    vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);
  });

  it('registra a primeira partida e persiste o resultado', () => {
    const summary = soloSummary(
      { score: 800, correct: 4, answered: 5, bestCombo: 3, fastestMs: 1800 },
      { mode: 'artist', difficulty: 'hard' },
      { session: { settings: makeSettings({ mode: 'artist', difficulty: 'hard' }), label: 'Queen', source: makeSource({ type: 'genre' }) } }
    );
    const result = recordGame(summary);

    expect(result.newRecord).toBe(true);
    expect(result.previousBest).toBe(0);
    expect(result.rank).toBe(1);
    // hard_hero: dificil, 5 respostas e 80% de acerto.
    expect(result.newAchievements).toEqual(['first_game', 'speedster', 'hard_hero']);
    expect(result.levelBefore).toBe(1);
    expect(result.levelAfter).toBe(1);

    expect(result.progress).toMatchObject({
      totalScore: 800,
      gamesPlayed: 1,
      totalCorrect: 4,
      totalAnswered: 5,
      bestCombo: 3,
      fastestMs: 1800,
      perfectGames: 0,
      duelWins: 0,
      bestScores: { 'artist:hard': 800 },
      modesPlayed: ['artist'],
      sourceTypes: ['genre'],
      achievements: ['first_game', 'speedster', 'hard_hero'],
    });
    expect(result.progress.ranking).toEqual([
      {
        score: 800,
        mode: 'artist',
        difficulty: 'hard',
        sourceName: 'Queen',
        correct: 4,
        total: 5,
        date: 1_700_000_000_000,
      },
    ]);
    expect(stored()).toEqual(result.progress);
  });

  it('acumula sobre o progresso existente sem duplicar modos e tipos de fonte', () => {
    seed({
      totalScore: 1000,
      gamesPlayed: 2,
      totalCorrect: 10,
      totalAnswered: 12,
      bestCombo: 6,
      fastestMs: 1000,
      modesPlayed: ['classic'],
      sourceTypes: ['artist'],
      achievements: ['first_game'],
      bestScores: { 'classic:medium': 900 },
    });
    const result = recordGame(soloSummary({ score: 500, correct: 2, answered: 3, bestCombo: 2, fastestMs: 1500 }));

    expect(result.progress).toMatchObject({
      totalScore: 1500,
      gamesPlayed: 3,
      totalCorrect: 12,
      totalAnswered: 15,
      bestCombo: 6,
      fastestMs: 1000,
      modesPlayed: ['classic'],
      sourceTypes: ['artist'],
    });
    expect(result.newRecord).toBe(false);
    expect(result.previousBest).toBe(900);
    expect(result.progress.bestScores['classic:medium']).toBe(900);
  });

  it('adiciona novos modos e tipos de fonte', () => {
    seed({ modesPlayed: ['classic'], sourceTypes: ['artist'] });
    const result = recordGame(
      soloSummary({}, { mode: 'survival' }, { session: { settings: makeSettings({ mode: 'survival' }), source: makeSource({ type: 'decade' }) } })
    );
    expect(result.progress.modesPlayed).toEqual(['classic', 'survival']);
    expect(result.progress.sourceTypes).toEqual(['artist', 'decade']);
  });

  it('atualiza bestCombo e fastestMs apenas quando melhores', () => {
    seed({ bestCombo: 2, fastestMs: 2000 });
    const better = recordGame(soloSummary({ bestCombo: 5, fastestMs: 1200 }));
    expect(better.progress.bestCombo).toBe(5);
    expect(better.progress.fastestMs).toBe(1200);

    const worse = recordGame(soloSummary({ bestCombo: 1, fastestMs: 3000 }));
    expect(worse.progress.bestCombo).toBe(5);
    expect(worse.progress.fastestMs).toBe(1200);
  });

  it('ignora fastestMs nulo e define o primeiro valor quando o progresso ainda nao tem', () => {
    const none = recordGame(soloSummary({ fastestMs: null }));
    expect(none.progress.fastestMs).toBeNull();

    const first = recordGame(soloSummary({ fastestMs: 4000 }));
    expect(first.progress.fastestMs).toBe(4000);
  });

  it('conta partidas perfeitas', () => {
    const result = recordGame(soloSummary({ score: 100 }, {}, { perfect: true }));
    expect(result.progress.perfectGames).toBe(1);
    expect(result.newAchievements).toContain('perfect');
  });

  it('nao e recorde quando a pontuacao e igual ao recorde anterior', () => {
    seed({ bestScores: { 'classic:medium': 500 } });
    const result = recordGame(soloSummary({ score: 500 }));
    expect(result.newRecord).toBe(false);
    expect(result.previousBest).toBe(500);
  });

  it('recorde preserva os recordes de outros modos', () => {
    seed({ bestScores: { 'classic:easy': 111 } });
    const result = recordGame(soloSummary({ score: 700 }));
    expect(result.progress.bestScores).toEqual({ 'classic:easy': 111, 'classic:medium': 700 });
    expect(result.newRecord).toBe(true);
  });

  it('pontuacao zero nunca e considerada recorde nem entra no top com posicao', () => {
    const result = recordGame(soloSummary({ score: 0 }));
    expect(result.newRecord).toBe(false);
    expect(result.rank).toBeNull();
    expect(result.progress.bestScores).toEqual({});
    // Mesmo assim fica registrada no ranking local.
    expect(result.progress.ranking).toHaveLength(1);
  });

  it('recorde anterior invalido (negativo) com pontuacao 0 atualiza o mapa mas nao marca recorde', () => {
    seed({ bestScores: { 'classic:medium': -5 } });
    const result = recordGame(soloSummary({ score: 0 }));
    expect(result.newRecord).toBe(false);
    expect(result.progress.bestScores['classic:medium']).toBe(0);
  });

  it('calcula nivel antes e depois', () => {
    seed({ totalScore: 1900 });
    const result = recordGame(soloSummary({ score: 300 }));
    expect(result.levelBefore).toBe(1);
    expect(result.levelAfter).toBe(2);
    expect(levelFromScore(result.progress.totalScore).level).toBe(2);
  });

  describe('ranking local', () => {
    it('ordena por pontuacao decrescente e informa a posicao', () => {
      seed({ ranking: [entry(900, 1), entry(500, 2), entry(100, 3)] });
      const result = recordGame(soloSummary({ score: 600 }));
      expect(result.rank).toBe(2);
      expect(result.progress.ranking.map((r) => r.score)).toEqual([900, 600, 500, 100]);
    });

    it('em empate o mais recente fica na frente', () => {
      seed({ ranking: [entry(500, 1)] });
      const result = recordGame(soloSummary({ score: 500 }));
      expect(result.rank).toBe(1);
      expect(result.progress.ranking[0].date).toBe(1_700_000_000_000);
      expect(result.progress.ranking[1].date).toBe(1);
    });

    it('mantem apenas as 10 melhores entradas', () => {
      seed({ ranking: Array.from({ length: 10 }, (_, i) => entry(1000 - i * 10, i)) });
      const result = recordGame(soloSummary({ score: 995 }));
      expect(result.rank).toBe(2);
      expect(result.progress.ranking).toHaveLength(10);
      expect(result.progress.ranking.map((r) => r.score)).not.toContain(910);
    });

    it('nao informa posicao quando fica fora do top 10', () => {
      seed({ ranking: Array.from({ length: 10 }, (_, i) => entry(1000 - i, i)) });
      const result = recordGame(soloSummary({ score: 50 }));
      expect(result.rank).toBeNull();
      expect(result.progress.ranking).toHaveLength(10);
      expect(result.progress.ranking.every((r) => r.score >= 991)).toBe(true);
    });

    it('a ultima posicao (10) ainda conta', () => {
      seed({ ranking: Array.from({ length: 9 }, (_, i) => entry(1000 - i, i)) });
      const result = recordGame(soloSummary({ score: 10 }));
      expect(result.rank).toBe(10);
    });
  });
});

describe('recordGame - multiplayer', () => {
  const duelSettings = makeSettings({ multiplayer: 'duel', playerNames: ['A', 'B'] });
  const twoPlayers = [
    makePlayer({ id: 0, score: 900, bestCombo: 2, fastestMs: 2500, correct: 3, answered: 4 }),
    makePlayer({ id: 1, name: 'Bob', score: 400, bestCombo: 7, fastestMs: 900, correct: 1, answered: 4 }),
  ];

  it('soma vitoria quando ha vencedor e nao altera estatisticas solo/ranking', () => {
    seed({ bestScores: { 'classic:medium': 50 } });
    const result = recordGame(
      makeSummary({ session: { settings: duelSettings }, players: twoPlayers, winnerId: 0 })
    );

    expect(result.progress.duelWins).toBe(1);
    expect(result.progress.gamesPlayed).toBe(1);
    expect(result.progress.totalScore).toBe(0);
    expect(result.progress.totalCorrect).toBe(0);
    expect(result.progress.totalAnswered).toBe(0);
    expect(result.progress.ranking).toEqual([]);
    expect(result.progress.bestScores).toEqual({ 'classic:medium': 50 });
    expect(result.newRecord).toBe(false);
    expect(result.rank).toBeNull();
    expect(result.previousBest).toBe(50);
    expect(result.newAchievements).toEqual(expect.arrayContaining(['first_game', 'duelist']));
  });

  it('considera combos e tempos de todos os jogadores', () => {
    const result = recordGame(makeSummary({ session: { settings: duelSettings }, players: twoPlayers, winnerId: 1 }));
    expect(result.progress.bestCombo).toBe(7);
    expect(result.progress.fastestMs).toBe(900);
  });

  it('empate (winnerId nulo) nao conta como vitoria', () => {
    const result = recordGame(makeSummary({ session: { settings: duelSettings }, players: twoPlayers, winnerId: null }));
    expect(result.progress.duelWins).toBe(0);
    expect(result.newAchievements).not.toContain('duelist');
  });

  it('em solo winnerId e ignorado para vitorias de duelo', () => {
    const result = recordGame(soloSummary({ score: 10 }, {}, { winnerId: 0 }));
    expect(result.progress.duelWins).toBe(0);
  });

  it('funciona no modo turnos', () => {
    const turnSettings = makeSettings({ multiplayer: 'turns', playerNames: ['A', 'B'] });
    const result = recordGame(makeSummary({ session: { settings: turnSettings }, players: twoPlayers, winnerId: 1 }));
    expect(result.progress.duelWins).toBe(1);
  });
});

describe('recordGame - conquistas', () => {
  beforeEach(() => {
    vi.spyOn(Date, 'now').mockReturnValue(1);
  });

  it('nao reconcede conquistas ja desbloqueadas', () => {
    seed({ achievements: ['first_game'] });
    const result = recordGame(soloSummary({ score: 10 }));
    expect(result.newAchievements).toEqual([]);
    expect(result.progress.achievements).toEqual(['first_game']);
  });

  it('desbloqueia varias e acumula com as anteriores', () => {
    seed({ achievements: ['veteran'] });
    const result = recordGame(
      soloSummary({ score: 5000, bestCombo: 6, fastestMs: 500, correct: 5, answered: 5 }, { difficulty: 'hard' }, { perfect: true })
    );
    expect(result.newAchievements).toEqual(
      expect.arrayContaining(['first_game', 'combo5', 'perfect', 'speedster', 'hard_hero', 'score_5000'])
    );
    expect(result.progress.achievements).toEqual(['veteran', ...result.newAchievements]);
    expect(stored().achievements).toEqual(result.progress.achievements);
  });

  it('usa o progresso atualizado (incluindo a partida atual) ao avaliar', () => {
    seed({ gamesPlayed: 9 });
    const result = recordGame(soloSummary({ score: 10 }));
    expect(result.progress.gamesPlayed).toBe(10);
    expect(result.newAchievements).toContain('veteran');
  });

  it('nao falha quando o armazenamento esta indisponivel e ainda devolve o resultado', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('cota excedida');
    });
    const result = recordGame(soloSummary({ score: 10 }));
    expect(result.progress.gamesPlayed).toBe(1);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});
