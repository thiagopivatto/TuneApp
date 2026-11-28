import { buildHistoryEntry } from '../../src/game/historyEntry';
import type { GameSummary } from '../../src/game/summary';
import {
  makeOnlinePlayer,
  makeOnlineSummary,
  makePlayer,
  makeSoloSummary,
  makeVersusSummary,
} from '../helpers/s1-history';

const NOW = new Date(2026, 10, 27, 18, 30, 0).getTime();

describe('buildHistoryEntry - solo', () => {
  const entry = buildHistoryEntry(makeSoloSummary(), NOW);

  it('preenche metadados, jogador dono e totais', () => {
    expect(entry).toMatchObject({
      playedAt: NOW,
      kind: 'solo',
      mode: 'classic',
      difficulty: 'medium',
      sourceType: 'artist',
      sourceName: 'Queen (mix)',
      sourceImage: 'label.jpg',
      playerName: 'Ana',
      score: 120,
      correct: 1,
      total: 3,
      accuracy: 33,
      bestCombo: 1,
      fastestMs: 4000,
      avgMs: 6000,
      durationMs: 27000,
      result: null,
      opponents: [],
      perfect: false,
    });
    expect(entry.online).toBeUndefined();
  });

  it('gera id unico (base36 do instante + sufixo aleatorio)', () => {
    expect(entry.id).toMatch(new RegExp(`^${NOW.toString(36)}-[a-z0-9]+$`));
    expect(buildHistoryEntry(makeSoloSummary(), NOW).id).not.toBe(entry.id);
  });

  it('usa Date.now() quando o instante nao e informado', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    expect(buildHistoryEntry(makeSoloSummary()).playedAt).toBe(NOW);
  });

  it('monta uma HistoryRound por rodada, com album/ano dos detalhes quando existem', () => {
    expect(entry.rounds).toHaveLength(3);
    expect(entry.rounds[0]).toEqual({
      index: 0,
      trackId: 't1',
      title: 'Faixa 1',
      artist: 'Artista 1',
      album: 'A Night at the Opera',
      cover: 'https://cdn/cover1.jpg',
      year: 1975,
      kind: 'title',
      correctAnswer: 'Faixa 1',
      answer: 'Faixa 1',
      correct: true,
      timedOut: false,
      elapsedMs: 4000,
      limitMs: 15000,
      points: 120,
      multiplier: 1.2,
    });
    // Sem detalhes: album da propria faixa e sem ano.
    expect(entry.rounds[1]).toMatchObject({ album: 'Album Deezer 2', kind: 'artist', answer: 'Errada', correct: false });
    expect(entry.rounds[1].year).toBeUndefined();
    expect(entry.rounds[1].limitMs).toBe(15000);
  });

  it('tempo esgotado: limite = tempo gasto e resposta nula; sem "others" em solo', () => {
    expect(entry.rounds[2]).toMatchObject({ answer: null, timedOut: true, elapsedMs: 15000, limitMs: 15000 });
    expect(entry.rounds.every((r) => r.others === undefined)).toBe(true);
  });

  it('accuracy = 0 e avgMs = null quando nada foi respondido', () => {
    const summary = makeSoloSummary();
    summary.players = [makePlayer(0, { name: 'Ana' })];
    summary.history = [];
    summary.totalQuestions = 0;
    const empty = buildHistoryEntry(summary, NOW);
    expect(empty).toMatchObject({ accuracy: 0, avgMs: null, durationMs: 0, rounds: [] });
  });

  it('preserva perfect do resumo', () => {
    expect(buildHistoryEntry({ ...makeSoloSummary(), perfect: true }, NOW).perfect).toBe(true);
  });
});

describe('buildHistoryEntry - duelo local', () => {
  it('registra jogador 1 como dono, oponentes e resposta dos outros', () => {
    const entry = buildHistoryEntry(makeVersusSummary(1), NOW);
    expect(entry).toMatchObject({
      kind: 'local_versus',
      playerName: 'Ana',
      opponents: ['Bia'],
      result: 'loss',
      accuracy: 50,
      avgMs: 4000,
      durationMs: 8000,
    });
    expect(entry.rounds[0].others).toEqual([
      { name: 'Bia', answer: 'Faixa 1', correct: true, elapsedMs: 7000, points: 90 },
    ]);
    // Bia nao respondeu na segunda rodada (Ana acertou antes).
    expect(entry.rounds[1].others).toEqual([{ name: 'Bia', answer: null, correct: false, elapsedMs: 0, points: 0 }]);
  });

  it('resultado: vitoria do jogador 1, derrota e empate', () => {
    expect(buildHistoryEntry(makeVersusSummary(0), NOW).result).toBe('win');
    expect(buildHistoryEntry(makeVersusSummary(1), NOW).result).toBe('loss');
    expect(buildHistoryEntry(makeVersusSummary(null), NOW).result).toBe('draw');
  });
});

describe('buildHistoryEntry - online', () => {
  it('usa o jogador cujo actorKey e o do proprio usuario', () => {
    const entry = buildHistoryEntry(makeOnlineSummary(), NOW);
    expect(entry).toMatchObject({
      kind: 'online',
      playerName: 'Nome 1',
      score: 130,
      correct: 1,
      accuracy: 50,
      fastestMs: 3500,
      avgMs: 3500,
      durationMs: 18500,
      opponents: ['Nome 0', 'Nome 2'],
      result: 'win',
      online: {
        matchId: 'match-1',
        playlist: 'arena_ffa',
        isRanked: true,
        placement: 1,
        mmrBefore: 801,
        mmrAfter: 821,
        tierAfter: 6,
      },
    });
  });

  it('rodada sem resposta do dono vira tempo esgotado (limite = maior tempo dos demais)', () => {
    const entry = buildHistoryEntry(makeOnlineSummary(), NOW);
    expect(entry.rounds[0].others).toEqual([
      { name: 'Nome 0', answer: 'Errada', correct: false, elapsedMs: 6000, points: 0 },
      { name: 'Nome 2', answer: 'Faixa 1', correct: true, elapsedMs: 9000, points: 60 },
    ]);
    expect(entry.rounds[1]).toMatchObject({
      answer: null,
      correct: false,
      timedOut: true,
      elapsedMs: 15000,
      limitMs: 15000,
      points: 0,
      multiplier: 1,
    });
    expect(entry.rounds[1].others?.map((o) => o.name)).toEqual(['Nome 0', 'Nome 2']);
  });

  it('rodada sem nenhuma resposta fica com tempo 0', () => {
    const summary = makeOnlineSummary();
    summary.history[1] = { ...summary.history[1], answers: [] };
    expect(buildHistoryEntry(summary, NOW).rounds[1]).toMatchObject({ timedOut: true, elapsedMs: 0, limitMs: 0 });
  });

  it('resultado conforme a colocacao', () => {
    expect(buildHistoryEntry(makeOnlineSummary([2, 1, 3]), NOW).result).toBe('win');
    expect(buildHistoryEntry(makeOnlineSummary([1, 2, 3]), NOW).result).toBe('loss');
    expect(buildHistoryEntry(makeOnlineSummary([1, 1, 3]), NOW).result).toBe('draw');
    expect(buildHistoryEntry(makeOnlineSummary([2, null, 3]), NOW).result).toBe('draw');
  });

  it('primeiro lugar compartilhado com outro jogador e empate', () => {
    expect(buildHistoryEntry(makeOnlineSummary([3, 1, 1]), NOW).result).toBe('draw');
  });

  it('sem actorKey correspondente cai no primeiro jogador', () => {
    const summary = makeOnlineSummary([1, 2, 3]);
    summary.online!.selfActorKey = 'ninguem';
    const entry = buildHistoryEntry(summary, NOW);
    expect(entry.playerName).toBe('Nome 0');
    expect(entry.result).toBe('win');
    expect(entry.opponents).toEqual(['Nome 1', 'Nome 2']);
  });

  it('tolera meta online sem jogadores (placement e MMR nulos, resultado empate)', () => {
    const summary: GameSummary = makeOnlineSummary();
    summary.online!.players = [];
    const entry = buildHistoryEntry(summary, NOW);
    expect(entry.result).toBe('draw');
    expect(entry.online).toMatchObject({ placement: null, mmrBefore: null, mmrAfter: null, tierAfter: null });
    expect(entry.playerName).toBe('Nome 0');
  });

  it('se summary.players for menor que a lista online usa o primeiro jogador', () => {
    const summary = makeOnlineSummary();
    summary.players = [summary.players[0]];
    summary.online!.players = [makeOnlinePlayer('actor:a'), makeOnlinePlayer('actor:me')];
    summary.online!.selfActorKey = 'actor:me';
    expect(buildHistoryEntry(summary, NOW).playerName).toBe('Nome 0');
  });
});
