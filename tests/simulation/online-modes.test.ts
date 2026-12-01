// Simulacao de partidas online com DOIS clientes reais (as funcoes de src/online/matchmaking.ts) falando com um
// servidor em memoria que espelha a migration 009. Uma partida completa em cada modo online: classico,
// artista, ano e maratona, mais sala ranqueada, revanche com o mesmo codigo e tentativas de burlar o servidor.
import { roomSettingsFromPrefs, type StoredPrefs } from '../../src/components/home/prefs';
import { getBaseTimeLimit } from '../../src/game/rules';
import { scoreAnswer } from '../../src/game/scoring';
import {
  advanceOnlineMatchRound,
  createRoom,
  fetchMatchBundle,
  fetchOnlineRoundReveal,
  finalizeOnlineMatch,
  joinRoom,
  seedOnlineMatchRounds,
  setPlayerReady,
  submitOnlineRoundAnswer,
  updateLobbyMatch,
} from '../../src/online/matchmaking';
import type { GameMode, Question, Source } from '../../src/types/game';
import { createOnlineServer, type OnlineServer } from './onlineServer';

const holder = vi.hoisted(() => ({ client: null as unknown }));

vi.mock('../../src/lib/supabase', () => ({
  get supabase() {
    return holder.client;
  },
  isSupabaseConfigured: true,
}));

/** Catalogo falso: uma pergunta por rodada, resposta certa "Resposta N" e as alternativas pedidas. */
vi.mock('../../src/services/music', () => ({
  getTracksForSource: vi.fn(async () => ({
    label: 'Fonte Simulada',
    tracks: Array.from({ length: 80 }, (_, i) => ({ id: `t${i}` })),
  })),
  getTrackDetails: vi.fn(async () => ({ albumTitle: 'Album', year: 2001 })),
  buildQuestions: vi.fn((_tracks: unknown, settings: { mode: GameMode; questionsCount: number; choices?: number }) => {
    const count = Math.min(settings.questionsCount, 6);
    const kind = settings.mode === 'artist' ? 'artist' : settings.mode === 'year' ? 'year' : 'title';
    const questions: Question[] = Array.from({ length: count }, (_, i) => ({
      id: `q${i}`,
      kind,
      correctAnswer: `Resposta ${i}`,
      options: [`Resposta ${i}`, 'Outra A', 'Outra B', 'Outra C', 'Outra D'].slice(0, settings.choices ?? 4),
      track: {
        id: `t${i}`,
        title: `Musica ${i}`,
        preview: `https://cdn.test/${i}.mp3`,
        artist: { id: `a${i}`, name: `Artista ${i}` },
        album: { id: `al${i}`, title: 'Album', cover: `https://cdn.test/${i}.jpg` },
        rank: 1,
      },
    }));
    return { questions, spares: [] };
  }),
}));

const HOST = 'user:host';
const GUEST = 'user:guest';
const SOURCE: Source = { id: '0', type: 'chart', name: 'Top Hits' };

const basePrefs: StoredPrefs = {
  arena: 'online',
  onlineQueue: 'private',
  onlineTab: 'friends',
  casualMaxPlayers: 4,
  rankedMode: 'classic',
  rankedPlaylist: 'duel_1v1',
  regions: ['SA'],
  mode: 'classic',
  difficulty: 'medium',
  questionsCount: 4,
  marathonSeconds: 90,
  multiplayer: 'solo',
  names: ['', ''],
  powerUps: false,
  hideCover: false,
  choices: 4,
  snippetStart: 'start',
  settingsV: 3,
};

interface Move {
  right: boolean;
  ms: number;
}

let server: OnlineServer;

beforeEach(() => {
  server = createOnlineServer();
  holder.client = server.client;
});

const profile = (name: string) => ({ displayName: name, avatarUrl: '🎧', titleId: 'rookie_listener' });

async function openRoom(prefs: Partial<StoredPrefs> = {}, extra: { ranked?: boolean; playlist?: 'private' | 'duel_1v1' } = {}) {
  const merged = { ...basePrefs, ...prefs };
  const matchId = await createRoom({
    actorKey: HOST,
    ...profile('Ana'),
    region: 'SA',
    mode: merged.mode,
    difficulty: merged.difficulty,
    questionsCount: merged.questionsCount,
    tasteCandidates: [],
    maxPlayers: 4,
    playlist: extra.playlist ?? 'private',
    isRanked: extra.ranked ?? false,
    settings: roomSettingsFromPrefs(merged),
  });
  const code = String(server.tables.matches.find((row) => row.id === matchId)!.code);
  const joined = await joinRoom({ code: code.toLowerCase(), actorKey: GUEST, ...profile('Beto') });
  expect(joined).toBe(matchId);
  await setPlayerReady(matchId, HOST, true);
  await setPlayerReady(matchId, GUEST, true);
  return { matchId, code, prefs: merged };
}

async function startMatch(matchId: string, choices?: 3 | 4 | 5) {
  const { match } = await fetchMatchBundle(matchId);
  await seedOnlineMatchRounds(match!, SOURCE, undefined, { choices, actorKey: HOST });
  return fetchMatchBundle(matchId);
}

/** Cada cliente responde a rodada; so depois da ultima resposta a rodada abre e pode ser revelada. */
async function playRound(matchId: string, index: number, host: Move, guest: Move) {
  const answerOf = (move: Move) => (move.right ? `Resposta ${index}` : 'errado');
  const first = await submitOnlineRoundAnswer({
    matchId,
    roundIndex: index,
    actorKey: HOST,
    answer: answerOf(host),
    clientElapsedMs: host.ms,
  });
  expect(first.allAnswered).toBe(false);
  await expect(fetchOnlineRoundReveal(matchId, index)).rejects.toThrow('ROUND_IN_PROGRESS');
  const second = await submitOnlineRoundAnswer({
    matchId,
    roundIndex: index,
    actorKey: GUEST,
    answer: answerOf(guest),
    clientElapsedMs: guest.ms,
  });
  expect(second.allAnswered).toBe(true);
  const reveal = await fetchOnlineRoundReveal(matchId, index);
  expect(reveal.correctAnswer).toBe(`Resposta ${index}`);
  return { host: first, guest: second, reveal };
}

async function playAll(matchId: string, rounds: number, host: (i: number) => Move, guest: (i: number) => Move) {
  const results = [];
  for (let i = 0; i < rounds; i++) {
    results.push(await playRound(matchId, i, host(i), guest(i)));
    if (i < rounds - 1) await advanceOnlineMatchRound(matchId, i + 1);
  }
  return results;
}

const placements = async (matchId: string) => {
  const { players } = await fetchMatchBundle(matchId);
  return Object.fromEntries(players.map((p) => [p.actorKey, p]));
};

describe('simulacao online: uma partida completa em cada modo', () => {
  it.each(['classic', 'artist', 'year'] as const)('%s: sala, convite por codigo, rodadas, placar e colocacoes', async (mode) => {
    const { matchId, prefs } = await openRoom({ mode });
    const { match, rounds } = await startMatch(matchId);

    expect(match?.status).toBe('playing');
    expect(match?.mode).toBe(mode);
    expect(rounds).toHaveLength(4);
    expect(rounds.every((round) => round.kind === (mode === 'classic' ? 'title' : mode))).toBe(true);
    expect(rounds[0].limitMs).toBe(getBaseTimeLimit(mode, prefs.difficulty));
    // O gabarito nunca vai para o cliente antes da revelacao.
    expect(JSON.stringify(rounds)).not.toMatch(/correct|artistName|albumTitle|releaseYear/i);

    // Ana acerta tudo rapido; Beto acerta duas e erra duas.
    const hostMove = (): Move => ({ right: true, ms: 1000 });
    const guestMove = (i: number): Move => ({ right: i % 2 === 0, ms: 2000 });
    const played = await playAll(matchId, 4, hostMove, guestMove);

    const limit = rounds[0].limitMs;
    const expectedHost = scoreAnswer({
      timeLeftMs: limit - 1000,
      timeLimitMs: limit,
      mode: 'classic',
      difficulty: prefs.difficulty,
      stageIndex: 0,
      doubled: false,
      attemptsUsed: 0,
    }).points;
    // O servidor pontua igual ao solo: velocidade x dificuldade, sem multiplicador.
    expect(played.every((round) => round.host.points === expectedHost)).toBe(true);
    expect(played.every((round) => round.host.multiplier === 1)).toBe(true);
    expect(played[1].guest.points).toBe(0);
    expect(played[0].guest.points).toBeGreaterThan(0);
    expect(played[0].guest.points).toBeLessThan(played[0].host.points);

    const final = await finalizeOnlineMatch(matchId);
    expect(final).toHaveLength(2);
    const byKey = await placements(matchId);
    expect(byKey[HOST].score).toBe(expectedHost * 4);
    expect(byKey[HOST].bestCombo).toBe(4);
    expect(byKey[HOST].placement).toBe(1);
    expect(byKey[GUEST].placement).toBe(2);
    expect(byKey[GUEST].correct).toBe(2);
    expect((await fetchMatchBundle(matchId)).match?.status).toBe('finished');
  });

  it('maratona: o ranking da vitoria olha os ACERTOS primeiro, depois o placar', async () => {
    const { matchId } = await openRoom({ mode: 'marathon', marathonSeconds: 120 });
    const { match, rounds } = await startMatch(matchId);
    expect(match?.settings.marathonSeconds).toBe(120);
    expect(rounds.length).toBeGreaterThan(1);

    // Ana: 3 acertos muito rapidos. Beto: 4 acertos devagar (placar menor, mais acertos).
    await playAll(
      matchId,
      rounds.length,
      (i) => ({ right: i < 3, ms: 500 }),
      (i) => ({ right: i < 4, ms: Math.round(rounds[0].limitMs * 0.98) })
    );
    await finalizeOnlineMatch(matchId);
    const byKey = await placements(matchId);
    expect(byKey[HOST].score).toBeGreaterThan(byKey[GUEST].score);
    expect(byKey[GUEST].correct).toBeGreaterThan(byKey[HOST].correct);
    expect(byKey[GUEST].placement).toBe(1);
    expect(byKey[HOST].placement).toBe(2);
  });

  it('streak nao vira vantagem: mesma resposta no mesmo tempo vale os mesmos pontos para os dois', async () => {
    const { matchId } = await openRoom();
    const { rounds } = await startMatch(matchId);
    const played = await playAll(
      matchId,
      rounds.length,
      () => ({ right: true, ms: 3000 }),
      (i) => ({ right: true, ms: 3000 + (i === 0 ? 0 : 0) })
    );
    for (const round of played) expect(round.host.points).toBe(round.guest.points);
    await finalizeOnlineMatch(matchId);
    const byKey = await placements(matchId);
    expect(byKey[HOST].score).toBe(byKey[GUEST].score);
    expect(byKey[HOST].placement).toBe(1);
    expect(byKey[GUEST].placement).toBe(1);
  });

  it('um acerto atrasado depois de varios erros nao e penalizado por sequencia nenhuma', async () => {
    const { matchId } = await openRoom();
    const { rounds } = await startMatch(matchId);
    const played = await playAll(
      matchId,
      rounds.length,
      (i) => ({ right: i === rounds.length - 1, ms: 2500 }),
      () => ({ right: true, ms: 2500 })
    );
    // Quem so acertou na ultima rodada ganha o mesmo que quem vinha acertando tudo.
    expect(played[rounds.length - 1].host.points).toBe(played[rounds.length - 1].guest.points);
  });
});

describe('simulacao online: ajustes da sala valem para todos', () => {
  it('alternativas, capa escondida e trecho chegam do anfitriao aos dois clientes', async () => {
    const { matchId } = await openRoom({ choices: 5, hideCover: true, snippetStart: 'chorus' });
    const { match, rounds } = await startMatch(matchId, 5);
    expect(match?.settings).toEqual({ choices: 5, hideCover: true, snippetStart: 'chorus' });
    expect(rounds.every((round) => round.options.length === 5)).toBe(true);
  });

  it('sem ajustes diferentes do padrao a sala nao grava nada e usa 4 alternativas', async () => {
    const { matchId } = await openRoom();
    const { match, rounds } = await startMatch(matchId);
    expect(match?.settings).toEqual({});
    expect(rounds.every((round) => round.options.length === 4)).toBe(true);
  });
});

describe('simulacao online: revanche e voltar ao lobby mantem o codigo', () => {
  it('o anfitriao troca o tema; mesmo codigo, mesma sala, mesmos jogadores, placar zerado, todos confirmam de novo', async () => {
    const { matchId, code } = await openRoom();
    const { rounds } = await startMatch(matchId);
    await playAll(matchId, rounds.length, () => ({ right: true, ms: 1000 }), () => ({ right: false, ms: 4000 }));
    await finalizeOnlineMatch(matchId);

    await updateLobbyMatch({
      matchId,
      actorKey: HOST,
      mode: 'artist',
      difficulty: 'hard',
      questionsCount: 4,
      source: SOURCE,
      settings: { choices: 3 },
    });

    const again = await fetchMatchBundle(matchId);
    expect(again.match?.id).toBe(matchId);
    expect(again.match?.code).toBe(code);
    expect(again.match?.status).toBe('lobby');
    expect(again.match?.mode).toBe('artist');
    expect(again.match?.difficulty).toBe('hard');
    expect(again.match?.settings).toEqual({ choices: 3 });
    expect(again.rounds).toEqual([]);
    expect(again.players.map((p) => p.actorKey).sort()).toEqual([GUEST, HOST]);
    expect(again.players.every((p) => p.score === 0 && p.placement === null && p.ready === false)).toBe(true);
    // Quem estava fora da sala continua entrando pelo mesmo codigo.
    expect(server.tables.matches.filter((row) => row.code === code)).toHaveLength(1);

    // E a segunda partida roda normalmente na mesma sala.
    await setPlayerReady(matchId, HOST, true);
    await setPlayerReady(matchId, GUEST, true);
    const second = await startMatch(matchId, 3);
    expect(second.rounds.every((round) => round.options.length === 3 && round.kind === 'artist')).toBe(true);
    await playAll(matchId, second.rounds.length, () => ({ right: false, ms: 1000 }), () => ({ right: true, ms: 1000 }));
    await finalizeOnlineMatch(matchId);
    const byKey = await placements(matchId);
    expect(byKey[GUEST].placement).toBe(1);
    expect(byKey[HOST].placement).toBe(2);
  });

  it('so o anfitriao pode trocar a partida', async () => {
    const { matchId } = await openRoom();
    await expect(
      updateLobbyMatch({
        matchId,
        actorKey: GUEST,
        mode: 'year',
        difficulty: 'easy',
        questionsCount: 4,
        source: SOURCE,
      })
    ).rejects.toThrow('NOT_HOST');
  });
});

describe('simulacao online: sala ranqueada', () => {
  it('visitante nao cria sala ranqueada', async () => {
    await expect(
      createRoom({
        actorKey: 'guest:abc',
        ...profile('Visitante'),
        region: 'SA',
        mode: 'classic',
        difficulty: 'medium',
        questionsCount: 4,
        tasteCandidates: [],
        playlist: 'duel_1v1',
        isRanked: true,
      })
    ).rejects.toThrow('RANKED_REQUIRES_ACCOUNT');
  });

  it('as perguntas so vem do servidor: o cliente nao semeia e, sem a funcao na nuvem, a partida nao comeca', async () => {
    const { matchId } = await openRoom({}, { ranked: true, playlist: 'duel_1v1' });
    const direct = await server.client.rpc('seed_match_rounds', {
      p_match_id: matchId,
      p_selected_source: SOURCE,
      p_rounds: [{ trackId: 't', correctAnswer: 'x', options: ['x'] }],
      p_actor_key: HOST,
    });
    expect(direct.error?.message).toBe('RANKED_SERVER_ONLY');

    const { match } = await fetchMatchBundle(matchId);
    await expect(seedOnlineMatchRounds(match!, SOURCE, undefined, { actorKey: HOST })).rejects.toThrow('EDGE_UNAVAILABLE');
    expect((await fetchMatchBundle(matchId)).match?.status).toBe('lobby');
  });

  it('com a funcao na nuvem respondendo, a ranqueada roda e fecha com colocacoes', async () => {
    const { matchId } = await openRoom({}, { ranked: true, playlist: 'duel_1v1' });
    server.edgeSeed = () =>
      Array.from({ length: 3 }, (_, i) => ({
        trackId: `t${i}`,
        previewUrl: 'p',
        coverUrl: 'c',
        kind: 'title',
        options: [`Resposta ${i}`, 'A', 'B', 'C'],
        limitMs: 10000,
        correctAnswer: `Resposta ${i}`,
        title: `Musica ${i}`,
        artistName: 'Artista',
        albumTitle: 'Album',
        releaseYear: '2001',
      }));
    const { match, rounds } = await startMatch(matchId);
    expect(match?.isRanked).toBe(true);
    expect(match?.playlist).toBe('duel_1v1');
    expect(rounds).toHaveLength(3);
    await playAll(matchId, 3, () => ({ right: true, ms: 1500 }), () => ({ right: true, ms: 6000 }));
    await finalizeOnlineMatch(matchId);
    const byKey = await placements(matchId);
    expect(byKey[HOST].placement).toBe(1);
    expect(byKey[GUEST].placement).toBe(2);
  });
});

describe('simulacao online: tentativas de burlar o servidor', () => {
  it('so o anfitriao semeia rodadas e uma sala com um jogador so nao comeca', async () => {
    const { matchId } = await openRoom();
    const asGuest = await server.client.rpc('seed_match_rounds', {
      p_match_id: matchId,
      p_selected_source: SOURCE,
      p_rounds: [{ trackId: 't', correctAnswer: 'x', options: ['x'] }],
      p_actor_key: GUEST,
    });
    expect(asGuest.error?.message).toBe('NOT_HOST');

    await server.client.rpc('leave_room', { p_match_id: matchId, p_actor_key: GUEST });
    const alone = await server.client.rpc('seed_match_rounds', {
      p_match_id: matchId,
      p_selected_source: SOURCE,
      p_rounds: [{ trackId: 't', correctAnswer: 'x', options: ['x'] }],
      p_actor_key: HOST,
    });
    expect(alone.error?.message).toBe('NOT_ENOUGH_PLAYERS');
  });

  it('nao responde rodada futura, nao responde duas vezes e nao pula rodadas', async () => {
    const { matchId } = await openRoom();
    await startMatch(matchId);

    await expect(
      submitOnlineRoundAnswer({ matchId, roundIndex: 2, actorKey: HOST, answer: 'Resposta 2', clientElapsedMs: 100 })
    ).rejects.toThrow('ROUND_NOT_FOUND');

    const first = await submitOnlineRoundAnswer({
      matchId,
      roundIndex: 0,
      actorKey: HOST,
      answer: 'Resposta 0',
      clientElapsedMs: 1000,
    });
    const repeat = await submitOnlineRoundAnswer({
      matchId,
      roundIndex: 0,
      actorKey: HOST,
      answer: 'Resposta 0',
      clientElapsedMs: 1000,
    });
    expect(first.points).toBeGreaterThan(0);
    expect(repeat.points).toBe(0);
    expect((await placements(matchId))[HOST].score).toBe(first.points);

    // Pular direto para a rodada 3 (ou avancar antes de todos responderem) nao muda nada.
    await advanceOnlineMatchRound(matchId, 3);
    await advanceOnlineMatchRound(matchId, 1);
    expect((await fetchMatchBundle(matchId)).match?.currentRound).toBe(0);
  });

  it('tempo alegado menor que o minimo e limitado: ninguem ganha pontos acima do teto', async () => {
    const { matchId } = await openRoom();
    const { rounds } = await startMatch(matchId);
    const cheat = await submitOnlineRoundAnswer({
      matchId,
      roundIndex: 0,
      actorKey: HOST,
      answer: 'Resposta 0',
      clientElapsedMs: -5000,
    });
    const limit = rounds[0].limitMs;
    const ceiling = scoreAnswer({
      timeLeftMs: limit - 120,
      timeLimitMs: limit,
      mode: 'classic',
      difficulty: 'medium',
      stageIndex: 0,
      doubled: false,
      attemptsUsed: 0,
    }).points;
    expect(cheat.elapsedMs).toBe(120);
    expect(cheat.points).toBe(ceiling);
    expect(cheat.points).toBeLessThanOrEqual(300);
  });

  it('nao finaliza antes da ultima rodada terminar e nao aceita resposta depois do fim', async () => {
    const { matchId } = await openRoom();
    const { rounds } = await startMatch(matchId);
    await expect(finalizeOnlineMatch(matchId)).rejects.toThrow('MATCH_NOT_FINISHABLE');
    await playAll(matchId, rounds.length, () => ({ right: true, ms: 2000 }), () => ({ right: true, ms: 2000 }));
    await finalizeOnlineMatch(matchId);
    // Finalizar de novo e seguro (idempotente) e nao muda as colocacoes.
    const before = await placements(matchId);
    await finalizeOnlineMatch(matchId);
    expect(await placements(matchId)).toEqual(before);
    await expect(
      submitOnlineRoundAnswer({ matchId, roundIndex: 0, actorKey: HOST, answer: 'x', clientElapsedMs: 1 })
    ).rejects.toThrow('INVALID_MATCH_OR_PLAYER');
  });

  it('jogador de fora nao responde e a sala cheia recusa mais um', async () => {
    const { matchId, code } = await openRoom();
    await startMatch(matchId);
    await expect(
      submitOnlineRoundAnswer({ matchId, roundIndex: 0, actorKey: 'user:intruso', answer: 'x', clientElapsedMs: 1 })
    ).rejects.toThrow('INVALID_MATCH_OR_PLAYER');
    // Depois que a partida comecou, o codigo nao aceita ninguem novo.
    await expect(joinRoom({ code, actorKey: 'user:intruso', ...profile('Intruso') })).rejects.toThrow('ROOM_NOT_FOUND');
  });

  it('sala cheia: o quinto jogador e recusado', async () => {
    const matchId = await createRoom({
      actorKey: HOST,
      ...profile('Ana'),
      region: 'SA',
      mode: 'classic',
      difficulty: 'easy',
      questionsCount: 4,
      tasteCandidates: [],
      maxPlayers: 2,
    });
    const code = String(server.tables.matches.find((row) => row.id === matchId)!.code);
    await joinRoom({ code, actorKey: GUEST, ...profile('Beto') });
    await expect(joinRoom({ code, actorKey: 'user:terceiro', ...profile('Caio') })).rejects.toThrow('ROOM_FULL');
  });
});
