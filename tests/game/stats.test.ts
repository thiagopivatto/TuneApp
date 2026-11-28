import { computeStats } from '../../src/game/stats';
import type { HistoryEntry, HistoryRound } from '../../src/types/history';
import { makeEntry, makeRound } from '../helpers/s1-history';

/** Dia/hora local de novembro de 2026. */
const at = (day: number, hour = 12): number => new Date(2026, 10, day, hour, 0, 0).getTime();
const NOW = at(27, 15);

function round(trackId: string, artist: string, extra: Partial<HistoryRound> = {}): HistoryRound {
  return makeRound({ trackId, title: `Faixa ${trackId}`, artist, cover: `${trackId}.jpg`, year: undefined, ...extra });
}

const wrong = { correct: false, answer: 'Errada' } as const;
const timeout = { correct: false, timedOut: true, answer: null } as const;

function fixtures(): HistoryEntry[] {
  const A = makeEntry({
    id: 'a', playedAt: at(27, 10), kind: 'solo', mode: 'classic', difficulty: 'easy', sourceName: 'Queen',
    score: 300, fastestMs: 3000, bestCombo: 3, durationMs: 20000, perfect: true, result: null,
    rounds: [
      round('t1', 'Queen', { year: 1975, elapsedMs: 3000 }),
      round('t2', 'Queen', { year: 1975, elapsedMs: 5000 }),
      round('t3', 'Queen', { year: 1985, elapsedMs: 9000, ...wrong }),
    ],
  });
  const B = makeEntry({
    id: 'b', playedAt: at(26, 22), kind: 'local_versus', mode: 'artist', difficulty: 'medium', sourceName: 'Queen',
    score: 100, fastestMs: 6000, bestCombo: 1, durationMs: 10000, result: 'loss',
    rounds: [
      round('t3', 'Queen', { year: 1985, elapsedMs: 7000, ...wrong }),
      round('t4', 'Abba', { elapsedMs: 6000 }),
      round('t5', 'Abba', { elapsedMs: 15000, ...timeout }),
    ],
  });
  const C = makeEntry({
    id: 'c', playedAt: at(25, 9), kind: 'online', mode: 'classic', difficulty: 'hard', sourceName: 'Rock',
    score: 700, fastestMs: null, bestCombo: 5, durationMs: 30000, result: 'win',
    online: { matchId: 'm', playlist: 'casual', isRanked: false, placement: 1, mmrBefore: null, mmrAfter: null, tierAfter: null },
    rounds: [round('t4', 'Abba', { elapsedMs: 4000 }), round('t6', 'Abba', { year: 1965, elapsedMs: 2000 })],
  });
  const D = makeEntry({
    id: 'd', playedAt: at(20, 12), kind: 'online', mode: 'complete', difficulty: 'medium', sourceName: 'Rock',
    score: 200, fastestMs: 2500, bestCombo: 2, durationMs: 5000, result: 'draw',
    online: { matchId: 'm2', playlist: 'casual', isRanked: false, placement: 3, mmrBefore: null, mmrAfter: null, tierAfter: null },
    rounds: [round('t3', 'Queen', { year: 1985, elapsedMs: 10000, ...wrong })],
  });
  const E = makeEntry({
    id: 'e', playedAt: at(20, 8), kind: 'online', mode: 'classic', difficulty: 'medium', sourceName: 'Queen',
    score: 50, fastestMs: null, bestCombo: 0, durationMs: 0, result: 'loss',
    online: { matchId: 'm3', playlist: 'casual', isRanked: false, placement: null, mmrBefore: null, mmrAfter: null, tierAfter: null },
    rounds: [],
  });
  const F = makeEntry({
    id: 'f', playedAt: at(19, 12), kind: 'online', mode: 'artist', difficulty: 'easy', sourceName: 'Queen',
    score: 10, fastestMs: null, bestCombo: 0, durationMs: 0, result: 'loss', rounds: [],
  });
  return [A, B, C, D, E, F];
}

describe('computeStats - totais', () => {
  const stats = computeStats(fixtures(), NOW);

  it('contagens de partidas e resultados', () => {
    expect(stats).toMatchObject({ games: 6, wins: 1, losses: 3, draws: 1 });
  });

  it('pontuacao', () => {
    expect(stats).toMatchObject({ totalScore: 1360, bestScore: 700, avgScore: 227 });
  });

  it('rodadas, aproveitamento e tempos', () => {
    expect(stats).toMatchObject({
      roundsPlayed: 9,
      roundsCorrect: 5,
      accuracy: 56,
      avgMs: 5750,
      fastestMs: 2500,
      bestCombo: 5,
      perfectGames: 1,
      timePlayedMs: 65000,
    });
  });

  it('online', () => {
    expect(stats.online).toEqual({ games: 4, wins: 1, bestPlacement: 1 });
  });
});

describe('computeStats - dias', () => {
  it('sequencia: dias consecutivos terminando hoje', () => {
    expect(computeStats(fixtures(), NOW).streakDays).toBe(3);
  });

  it('sequencia continua valendo se a ultima partida foi ontem', () => {
    expect(computeStats(fixtures(), at(28, 10)).streakDays).toBe(3);
    const entries = [makeEntry({ id: 'y1', playedAt: at(26) }), makeEntry({ id: 'y2', playedAt: at(25) })];
    expect(computeStats(entries, NOW).streakDays).toBe(2);
  });

  it('sequencia zera se a ultima partida e mais antiga que ontem', () => {
    expect(computeStats([makeEntry({ playedAt: at(24) })], NOW).streakDays).toBe(0);
  });

  it('last7Days: 7 itens do mais antigo ate hoje, mesmo sem partidas', () => {
    const { last7Days } = computeStats(fixtures(), NOW);
    expect(last7Days.map((d) => d.date)).toEqual([
      '2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27',
    ]);
    expect(last7Days[0]).toEqual({ date: '2026-11-21', games: 0, score: 0, accuracy: 0 });
    expect(last7Days[4]).toEqual({ date: '2026-11-25', games: 1, score: 700, accuracy: 100 });
    expect(last7Days[5]).toEqual({ date: '2026-11-26', games: 1, score: 100, accuracy: 33 });
    expect(last7Days[6]).toEqual({ date: '2026-11-27', games: 1, score: 300, accuracy: 67 });
  });

  it('last7Days soma varias partidas do mesmo dia e atravessa virada de mes', () => {
    const now = new Date(2026, 2, 2, 10).getTime();
    const entries = [
      makeEntry({ id: 'x1', playedAt: new Date(2026, 1, 28, 9).getTime(), score: 10, rounds: [round('t1', 'A')] }),
      makeEntry({ id: 'x2', playedAt: new Date(2026, 1, 28, 20).getTime(), score: 20, rounds: [round('t2', 'A', wrong)] }),
    ];
    const { last7Days } = computeStats(entries, now);
    expect(last7Days.map((d) => d.date)).toEqual([
      '2026-02-24', '2026-02-25', '2026-02-26', '2026-02-27', '2026-02-28', '2026-03-01', '2026-03-02',
    ]);
    expect(last7Days[4]).toEqual({ date: '2026-02-28', games: 2, score: 30, accuracy: 50 });
  });

  it('scoreTrend: da mais antiga para a mais recente', () => {
    const { scoreTrend } = computeStats(fixtures(), NOW);
    expect(scoreTrend.map((p) => p.score)).toEqual([10, 50, 200, 700, 100, 300]);
    expect(scoreTrend[0]).toEqual({ playedAt: at(19, 12), score: 10 });
  });

  it('scoreTrend: so as ultimas 20 partidas', () => {
    const many = Array.from({ length: 25 }, (_, i) => makeEntry({ id: `m${i}`, playedAt: i + 1, score: i }));
    const { scoreTrend } = computeStats(many, NOW);
    expect(scoreTrend).toHaveLength(20);
    expect(scoreTrend[0].score).toBe(5);
    expect(scoreTrend[19].score).toBe(24);
  });

  it('usa Date.now() quando o instante nao e informado', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    expect(computeStats(fixtures()).streakDays).toBe(3);
  });
});

describe('computeStats - grupos', () => {
  const stats = computeStats(fixtures(), NOW);

  it('byMode ordenado por partidas', () => {
    expect(stats.byMode).toEqual([
      { key: 'classic', games: 3, accuracy: 80, avgScore: 350, bestScore: 700 },
      { key: 'artist', games: 2, accuracy: 33, avgScore: 55, bestScore: 100 },
      { key: 'complete', games: 1, accuracy: 0, avgScore: 200, bestScore: 200 },
    ]);
  });

  it('byDifficulty', () => {
    expect(stats.byDifficulty).toEqual([
      { key: 'medium', games: 3, accuracy: 25, avgScore: 117, bestScore: 200 },
      { key: 'easy', games: 2, accuracy: 67, avgScore: 155, bestScore: 300 },
      { key: 'hard', games: 1, accuracy: 100, avgScore: 700, bestScore: 700 },
    ]);
  });

  it('byKind', () => {
    expect(stats.byKind).toEqual([
      { key: 'online', games: 4, accuracy: 67, avgScore: 240, bestScore: 700 },
      { key: 'solo', games: 1, accuracy: 67, avgScore: 300, bestScore: 300 },
      { key: 'local_versus', games: 1, accuracy: 33, avgScore: 100, bestScore: 100 },
    ]);
  });

  it('topSources agrupa por nome e limita a 5', () => {
    expect(stats.topSources).toEqual([
      { name: 'Queen', games: 4 },
      { name: 'Rock', games: 2 },
    ]);
    const many = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].flatMap((name, i) =>
      Array.from({ length: i + 1 }, (_, n) => makeEntry({ id: `${name}${n}`, sourceName: name }))
    );
    expect(computeStats(many, NOW).topSources.map((s) => s.name)).toEqual(['g', 'f', 'e', 'd', 'c']);
  });
});

describe('computeStats - artistas, musicas e decadas', () => {
  const stats = computeStats(fixtures(), NOW);

  it('topArtists por rodadas jogadas', () => {
    expect(stats.topArtists).toEqual([
      { name: 'Queen', plays: 5, correct: 2, accuracy: 40 },
      { name: 'Abba', plays: 4, correct: 3, accuracy: 75 },
    ]);
  });

  it('topArtists: empate em rodadas desempata por aproveitamento e limita a 5', () => {
    const entry = makeEntry({
      rounds: [
        round('1', 'X'), round('2', 'X', wrong),
        round('3', 'Y'), round('4', 'Y'),
        round('5', 'A'), round('6', 'B'), round('7', 'C'), round('8', 'D'),
      ],
    });
    const names = computeStats([entry], NOW).topArtists.map((a) => a.name);
    expect(names).toHaveLength(5);
    expect(names.slice(0, 2)).toEqual(['Y', 'X']);
  });

  it('bestArtists: minimo de 3 rodadas, ordenado por aproveitamento', () => {
    expect(stats.bestArtists.map((a) => [a.name, a.accuracy])).toEqual([
      ['Abba', 75],
      ['Queen', 40],
    ]);
  });

  it('bestArtists: empate em aproveitamento desempata por rodadas; ignora quem tem menos de 3', () => {
    const entry = makeEntry({
      rounds: [
        round('1', 'P'), round('2', 'P'), round('3', 'P'),
        round('4', 'Q'), round('5', 'Q'), round('6', 'Q'), round('7', 'Q'),
        round('8', 'Poucos'), round('9', 'Poucos'),
      ],
    });
    expect(computeStats([entry], NOW).bestArtists.map((a) => a.name)).toEqual(['Q', 'P']);
  });

  it('bestArtists limita a 5', () => {
    const rounds = ['a', 'b', 'c', 'd', 'e', 'f'].flatMap((artist) =>
      [1, 2, 3].map((n) => round(`${artist}${n}`, artist))
    );
    expect(computeStats([makeEntry({ rounds })], NOW).bestArtists).toHaveLength(5);
  });

  it('hardestTracks: so faixas com erros, agrupadas por trackId, mais erradas primeiro', () => {
    expect(stats.hardestTracks).toEqual([
      { trackId: 't3', title: 'Faixa t3', artist: 'Queen', cover: 't3.jpg', plays: 3, misses: 3 },
      { trackId: 't5', title: 'Faixa t5', artist: 'Abba', cover: 't5.jpg', plays: 1, misses: 1 },
    ]);
  });

  it('hardestTracks limita a 5', () => {
    const rounds = Array.from({ length: 7 }, (_, i) => round(`h${i}`, 'A', wrong));
    expect(computeStats([makeEntry({ rounds })], NOW).hardestTracks).toHaveLength(5);
  });

  it('byDecade: so rodadas com ano, ordenado do mais antigo para o mais novo', () => {
    expect(stats.byDecade).toEqual([
      { decade: '1960s', plays: 1, accuracy: 100 },
      { decade: '1970s', plays: 2, accuracy: 100 },
      { decade: '1980s', plays: 3, accuracy: 0 },
    ]);
  });
});

describe('computeStats - casos limite', () => {
  it('lista vazia: zeros, arrays vazios e null', () => {
    const stats = computeStats([], NOW);
    expect(stats).toMatchObject({
      games: 0, wins: 0, losses: 0, draws: 0, totalScore: 0, bestScore: 0, avgScore: 0,
      roundsPlayed: 0, roundsCorrect: 0, accuracy: 0, avgMs: null, fastestMs: null,
      bestCombo: 0, perfectGames: 0, timePlayedMs: 0, streakDays: 0,
      scoreTrend: [], byMode: [], byDifficulty: [], byKind: [], topSources: [],
      topArtists: [], bestArtists: [], hardestTracks: [], byDecade: [],
      online: { games: 0, wins: 0, bestPlacement: null },
    });
    expect(stats.last7Days).toHaveLength(7);
    expect(stats.last7Days.every((d) => d.games === 0 && d.score === 0 && d.accuracy === 0)).toBe(true);
  });

  it('avgMs e null quando todas as rodadas esgotaram o tempo', () => {
    const entry = makeEntry({ rounds: [round('t1', 'A', timeout), round('t2', 'A', timeout)], fastestMs: null });
    const stats = computeStats([entry], NOW);
    expect(stats.avgMs).toBeNull();
    expect(stats.fastestMs).toBeNull();
    expect(stats.accuracy).toBe(0);
  });
});
