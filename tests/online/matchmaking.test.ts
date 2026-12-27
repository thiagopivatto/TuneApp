// Regressao do cliente de matchmaking online (RPCs, mapeadores e fallback de geracao de rodadas).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeSupabase, supabaseHolder, type FakeSupabase } from '../helpers/g4-fakeSupabase';
import type { OnlineMatch } from '../../src/types/online';
import type { Source, Track } from '../../src/types/game';

vi.mock('../../src/lib/supabase', async () => {
  const h = await import('../helpers/g4-fakeSupabase');
  return {
    get supabase() {
      return h.supabaseHolder.client;
    },
    isSupabaseConfigured: true,
    getSupabaseUrl: () => '',
  };
});

const music = vi.hoisted(() => ({
  getTracksForSource: vi.fn(),
  buildQuestions: vi.fn(),
  getTrackDetails: vi.fn(),
}));
vi.mock('../../src/services/music', () => music);

import {
  advanceOnlineMatchRound,
  createRoom,
  enqueueOrFindMatch,
  fetchMatchBundle,
  fetchOnlineRoundReveal,
  finalizeOnlineMatch,
  joinRoom,
  leaveQueue,
  leaveRoom,
  parseRoomSettings,
  setPlayerReady,
  pickWinningTheme,
  seedOnlineMatchRounds,
  submitOnlineRoundAnswer,
  submitThemeVote,
  updateLobbyMatch,
  listOpenRooms,
} from '../../src/online/matchmaking';

const SOURCE: Source = { id: '10', type: 'artist', name: 'Daft Punk', emoji: '🤖' };

function makeMatch(overrides: Partial<OnlineMatch> = {}): OnlineMatch {
  return {
    id: 'm1',
    code: 'ABCD',
    playlist: 'casual',
    isRanked: false,
    region: 'SA',
    hostActorKey: 'host',
    status: 'voting',
    mode: 'classic',
    difficulty: 'medium',
    questionsCount: 5,
    maxPlayers: 6,
    listed: false,
    themeCandidates: [],
    themeVotes: {},
    selectedSource: null,
    currentRound: 0,
    roundStartedAt: null,
    settings: {},
    ...overrides,
  };
}

let fake: FakeSupabase;

beforeEach(() => {
  fake = createFakeSupabase();
  supabaseHolder.client = fake;
});

/* ------------------------------------------------------------------------ */
describe('matchmaking sem Supabase configurado', () => {
  beforeEach(() => {
    supabaseHolder.client = null;
  });

  it('enqueueOrFindMatch, createRoom, joinRoom, seed, submit e reveal lancam SUPABASE_NOT_CONFIGURED', async () => {
    await expect(
      enqueueOrFindMatch({
        actorKey: 'a',
        displayName: 'A',
        avatarUrl: 'x',
        titleId: 't',
        playlist: 'casual',
        regions: [],
        tasteCandidates: [],
      })
    ).rejects.toThrow('SUPABASE_NOT_CONFIGURED');
    await expect(
      createRoom({
        actorKey: 'a',
        displayName: 'A',
        avatarUrl: 'x',
        titleId: 't',
        region: 'SA',
        mode: 'classic',
        difficulty: 'easy',
        questionsCount: 5,
        tasteCandidates: [],
      })
    ).rejects.toThrow('SUPABASE_NOT_CONFIGURED');
    await expect(
      joinRoom({ code: 'X', actorKey: 'a', displayName: 'A', avatarUrl: 'x', titleId: 't' })
    ).rejects.toThrow('SUPABASE_NOT_CONFIGURED');
    await expect(seedOnlineMatchRounds(makeMatch(), SOURCE)).rejects.toThrow('SUPABASE_NOT_CONFIGURED');
    await expect(
      submitOnlineRoundAnswer({ matchId: 'm', roundIndex: 0, actorKey: 'a', answer: 'x', clientElapsedMs: 1 })
    ).rejects.toThrow('SUPABASE_NOT_CONFIGURED');
    await expect(fetchOnlineRoundReveal('m', 0)).rejects.toThrow('SUPABASE_NOT_CONFIGURED');
  });

  it('leaveQueue, submitThemeVote e advanceOnlineMatchRound sao no-ops silenciosos', async () => {
    await expect(leaveQueue('a')).resolves.toBeUndefined();
    await expect(submitThemeVote('m', 'a', 1)).resolves.toBeUndefined();
    await expect(advanceOnlineMatchRound('m', 1)).resolves.toBeUndefined();
  });

  it('fetchMatchBundle devolve bundle vazio e finalizeOnlineMatch devolve lista vazia', async () => {
    await expect(fetchMatchBundle('m')).resolves.toEqual({ match: null, players: [], rounds: [] });
    await expect(finalizeOnlineMatch('m')).resolves.toEqual([]);
  });

  it('listOpenRooms sem Supabase devolve lista vazia', async () => {
    await expect(listOpenRooms()).resolves.toEqual([]);
  });

  it('setPlayerReady sem Supabase e um no-op silencioso', async () => {
    await expect(setPlayerReady('m1', 'guest_1', true)).resolves.toBeUndefined();
  });
});

/* ------------------------------------------------------------------------ */
describe('enqueueOrFindMatch', () => {
  const base = {
    actorKey: 'user:1',
    displayName: 'Ana',
    avatarUrl: '🎧',
    titleId: 'rookie_listener',
    playlist: 'duel_1v1' as const,
    regions: ['EU' as const, 'NA' as const],
    tasteCandidates: [SOURCE],
  };

  it('mapeia os parametros para snake_case e devolve o id como string', async () => {
    fake.rpcHandlers.find_or_enqueue_match = { data: 123, error: null };
    await expect(enqueueOrFindMatch(base)).resolves.toBe('123');
    expect(fake.rpc).toHaveBeenCalledWith('find_or_enqueue_match', {
      p_actor_key: 'user:1',
      p_display_name: 'Ana',
      p_avatar_url: '🎧',
      p_title_id: 'rookie_listener',
      p_playlist: 'duel_1v1',
      p_regions: ['EU', 'NA'],
      p_taste: [SOURCE],
      p_mode: 'classic',
    });
  });

  it('usa a regiao SA quando nenhuma regiao e informada', async () => {
    fake.rpcHandlers.find_or_enqueue_match = { data: 'm1', error: null };
    await enqueueOrFindMatch({ ...base, regions: [] });
    expect(fake.rpc.mock.calls[0][1]).toMatchObject({ p_regions: ['SA'] });
  });

  it('devolve null quando ainda nao ha partida (fila)', async () => {
    fake.rpcHandlers.find_or_enqueue_match = { data: null, error: null };
    await expect(enqueueOrFindMatch(base)).resolves.toBeNull();
  });

  it('propaga a mensagem de erro do RPC', async () => {
    fake.rpcHandlers.find_or_enqueue_match = { data: null, error: { message: 'boom' } };
    await expect(enqueueOrFindMatch(base)).rejects.toThrow('boom');
  });
});

describe('leaveQueue', () => {
  it('chama leave_matchmaking_queue com a chave do ator', async () => {
    await leaveQueue('user:1');
    expect(fake.rpc).toHaveBeenCalledWith('leave_matchmaking_queue', { p_actor_key: 'user:1' });
  });
});

/* ------------------------------------------------------------------------ */
describe('createRoom', () => {
  const params = {
    actorKey: 'user:1',
    displayName: 'Ana',
    avatarUrl: '🎧',
    titleId: 'rookie_listener',
    region: 'EU' as const,
    mode: 'artist' as const,
    difficulty: 'hard' as const,
    questionsCount: 8,
    tasteCandidates: [SOURCE],
  };

  it('envia os parametros mapeados e devolve o codigo da sala', async () => {
    fake.rpcHandlers.create_private_room = { data: 'ROOM1', error: null };
    await expect(createRoom(params)).resolves.toBe('ROOM1');
    expect(fake.rpc).toHaveBeenCalledWith('create_private_room', {
      p_actor_key: 'user:1',
      p_display_name: 'Ana',
      p_avatar_url: '🎧',
      p_title_id: 'rookie_listener',
      p_region: 'EU',
      p_mode: 'artist',
      p_difficulty: 'hard',
      p_questions_count: 8,
      p_taste: [SOURCE],
      p_max_players: 6,
      p_listed: false,
      p_playlist: 'private',
      p_is_ranked: false,
      p_settings: {},
    });
  });

  it('sala ranqueada envia a fila ranqueada, p_is_ranked e os ajustes da sala', async () => {
    fake.rpcHandlers.create_private_room = { data: 'RANK1', error: null };
    await expect(
      createRoom({ ...params, playlist: 'duel_1v1', isRanked: true, settings: { choices: 5, hideCover: true } })
    ).resolves.toBe('RANK1');
    expect(fake.rpc).toHaveBeenCalledWith(
      'create_private_room',
      expect.objectContaining({
        p_playlist: 'duel_1v1',
        p_is_ranked: true,
        p_settings: { choices: 5, hideCover: true },
      })
    );
  });

  it('sala ranqueada nao cai na funcao antiga: avisa que o banco precisa da migration', async () => {
    fake.rpcHandlers.create_private_room = {
      data: null,
      error: { message: 'Could not find the function public.create_private_room' },
    };
    await expect(createRoom({ ...params, playlist: 'duel_1v1', isRanked: true })).rejects.toThrow(
      'RANKED_ROOM_UNAVAILABLE'
    );
  });

  it('propaga a mensagem do erro retornado', async () => {
    fake.rpcHandlers.create_private_room = { data: null, error: { message: 'limite' } };
    await expect(createRoom(params)).rejects.toThrow('limite');
  });

  it('usa a funcao antiga quando o banco ainda nao tem teto, lista e playlist', async () => {
    fake.rpcHandlers.create_private_room = async (args) =>
      'p_max_players' in args
        ? { data: null, error: { message: 'Could not find the function public.create_private_room' } }
        : { data: 'ROOM-OLD', error: null };
    await expect(createRoom({ ...params, maxPlayers: 8, listed: true, playlist: 'casual' })).resolves.toBe('ROOM-OLD');
    expect(fake.rpc).toHaveBeenLastCalledWith('create_private_room', {
      p_actor_key: 'user:1',
      p_display_name: 'Ana',
      p_avatar_url: '🎧',
      p_title_id: 'rookie_listener',
      p_region: 'EU',
      p_mode: 'artist',
      p_difficulty: 'hard',
      p_questions_count: 8,
      p_taste: [SOURCE],
    });
  });

  it('lanca ROOM_CREATE_FAILED quando nao ha dado nem erro', async () => {
    fake.rpcHandlers.create_private_room = { data: null, error: null };
    await expect(createRoom(params)).rejects.toThrow('ROOM_CREATE_FAILED');
  });
});

describe('setPlayerReady', () => {
  it('marca pronto pela funcao do banco', async () => {
    fake.rpcHandlers.set_player_ready = { data: null, error: null };
    await setPlayerReady('m1', 'guest_1', true);
    expect(fake.rpc).toHaveBeenCalledWith('set_player_ready', {
      p_match_id: 'm1',
      p_actor_key: 'guest_1',
      p_ready: true,
    });
    expect(fake.queries.some((query) => query.table === 'match_players')).toBe(false);
  });

  it('volta para a tabela quando a funcao ainda nao existe', async () => {
    fake.rpcHandlers.set_player_ready = {
      data: null,
      error: { message: 'Could not find the function public.set_player_ready' },
    };
    await setPlayerReady('m1', 'guest_1', false);
    const players = fake.queries.find((query) => query.table === 'match_players');
    expect(players?.calls).toContainEqual({ method: 'update', args: [{ ready: false }] });
    expect(players?.calls).toContainEqual({ method: 'eq', args: ['actor_key', 'guest_1'] });
  });

  it('nao escreve na tabela quando o erro e outro', async () => {
    fake.rpcHandlers.set_player_ready = { data: null, error: { message: 'limite' } };
    await setPlayerReady('m1', 'guest_1', true);
    expect(fake.queries.some((query) => query.table === 'match_players')).toBe(false);
  });
});

describe('updateLobbyMatch', () => {
  const params = {
    matchId: 'm1',
    actorKey: 'host',
    mode: 'artist' as const,
    difficulty: 'hard' as const,
    questionsCount: 10,
    source: SOURCE,
  };

  it('chama a funcao do banco com a partida, o autor e os novos ajustes', async () => {
    fake.rpcHandlers.update_lobby_match = { data: null, error: null };
    await updateLobbyMatch(params);
    expect(fake.rpc).toHaveBeenCalledWith('update_lobby_match', {
      p_match_id: 'm1',
      p_actor_key: 'host',
      p_mode: 'artist',
      p_difficulty: 'hard',
      p_questions_count: 10,
      p_source: SOURCE,
      p_settings: {},
    });
  });

  it('envia os ajustes da sala quando informados', async () => {
    await updateLobbyMatch({ ...params, settings: { choices: 3, snippetStart: 'random' } });
    expect(fake.rpc).toHaveBeenCalledWith(
      'update_lobby_match',
      expect.objectContaining({ p_settings: { choices: 3, snippetStart: 'random' } })
    );
  });

  it('nunca escreve direto nas tabelas (so pela funcao que confere o anfitriao)', async () => {
    fake.rpcHandlers.update_lobby_match = { data: null, error: null };
    await updateLobbyMatch(params);
    expect(fake.queries.some((query) => query.table === 'matches' || query.table === 'match_players')).toBe(false);
  });

  it('repassa a recusa do servidor (ex.: quem nao e anfitriao)', async () => {
    fake.rpcHandlers.update_lobby_match = { data: null, error: { message: 'NOT_HOST' } };
    await expect(updateLobbyMatch(params)).rejects.toThrow('NOT_HOST');
  });

  it('sem Supabase configurado lanca SUPABASE_NOT_CONFIGURED', async () => {
    supabaseHolder.client = null;
    await expect(updateLobbyMatch(params)).rejects.toThrow('SUPABASE_NOT_CONFIGURED');
  });
});

describe('joinRoom', () => {
  const params = { code: 'ABCD', actorKey: 'user:2', displayName: 'Bia', avatarUrl: '🎸', titleId: 'rookie_listener' };

  it('entra na sala pelo codigo e devolve o id da partida', async () => {
    fake.rpcHandlers.join_room_by_code = { data: 77, error: null };
    await expect(joinRoom(params)).resolves.toBe('77');
    expect(fake.rpc).toHaveBeenCalledWith('join_room_by_code', {
      p_code: 'ABCD',
      p_actor_key: 'user:2',
      p_display_name: 'Bia',
      p_avatar_url: '🎸',
      p_title_id: 'rookie_listener',
    });
  });

  it('propaga erro do RPC', async () => {
    fake.rpcHandlers.join_room_by_code = { data: null, error: { message: 'sala cheia' } };
    await expect(joinRoom(params)).rejects.toThrow('sala cheia');
  });

  it('lanca ROOM_NOT_FOUND quando nao retorna dado', async () => {
    fake.rpcHandlers.join_room_by_code = { data: null, error: null };
    await expect(joinRoom(params)).rejects.toThrow('ROOM_NOT_FOUND');
  });
});

/* ------------------------------------------------------------------------ */
describe('fetchMatchBundle', () => {
  it('consulta as tres tabelas filtrando pelo id da partida e ordenando', async () => {
    await fetchMatchBundle('m9');
    const byTable = Object.fromEntries(fake.queries.map((q) => [q.table, q.calls]));
    expect(Object.keys(byTable).sort()).toEqual(['match_players', 'match_rounds_public', 'matches']);
    expect(byTable.matches).toEqual([
      { method: 'select', args: ['*'] },
      { method: 'eq', args: ['id', 'm9'] },
      { method: 'maybeSingle', args: [] },
    ]);
    expect(byTable.match_players).toContainEqual({ method: 'eq', args: ['match_id', 'm9'] });
    expect(byTable.match_players).toContainEqual({ method: 'order', args: ['joined_at', { ascending: true }] });
    expect(byTable.match_rounds_public).toContainEqual({ method: 'order', args: ['round_index', { ascending: true }] });
  });

  it('devolve match null e listas vazias quando as tabelas retornam null', async () => {
    fake.tables.matches = { data: null, error: null };
    fake.tables.match_players = { data: null, error: null };
    fake.tables.match_rounds_public = { data: null, error: null };
    await expect(fetchMatchBundle('m1')).resolves.toEqual({ match: null, players: [], rounds: [] });
  });

  it('aplica os valores padrao quando as colunas estao ausentes', async () => {
    fake.tables.matches = { data: { id: 5 }, error: null };
    fake.tables.match_players = { data: [{ actor_key: 'k1' }], error: null };
    fake.tables.match_rounds_public = { data: [{}], error: null };

    const bundle = await fetchMatchBundle('5');

    expect(bundle.match).toEqual({
      id: '5',
      code: '',
      playlist: 'casual',
      isRanked: false,
      region: 'SA',
      hostActorKey: '',
      status: 'voting',
      mode: 'classic',
      difficulty: 'medium',
      questionsCount: 10,
      maxPlayers: 6,
      listed: false,
      themeCandidates: [],
      themeVotes: {},
      selectedSource: null,
      currentRound: 0,
      roundStartedAt: null,
      settings: {},
    });
    expect(bundle.players).toEqual([
      {
        actorKey: 'k1',
        userId: null,
        displayName: 'Player',
        avatarUrl: '🎧',
        titleId: 'rookie_listener',
        team: 0,
        mmrBefore: 600,
        mmrAfter: null,
        tierBefore: 0,
        tierAfter: null,
        divBefore: 0,
        divAfter: null,
        rewardLevelAfter: null,
        rewardWinsAfter: null,
        score: 0,
        combo: 0,
        bestCombo: 0,
        correct: 0,
        fastestMs: null,
        placement: null,
        ready: false,
        level: 1,
        xp: 0,
      },
    ]);
    expect(bundle.rounds).toEqual([
      { roundIndex: 0, trackId: '', previewUrl: '', coverUrl: '', kind: 'title', options: [], limitMs: 10000 },
    ]);
  });

  it('completa nivel e XP dos jogadores com perfil e ignora quem nao tem linha', async () => {
    fake.tables.matches = { data: { id: 'm1' }, error: null };
    fake.tables.match_players = {
      data: [
        { actor_key: 'k1', user_id: 'u1' },
        { actor_key: 'k2', user_id: 'u2' },
        { actor_key: 'guest' },
      ],
      error: null,
    };
    fake.tables.profiles = { data: [{ id: 'u1' }], error: null };
    fake.tables.match_rounds_public = { data: [], error: null };

    const bundle = await fetchMatchBundle('m1');
    expect(bundle.players.map((player) => ({ userId: player.userId, level: player.level, xp: player.xp }))).toEqual([
      { userId: 'u1', level: 1, xp: 0 },
      { userId: 'u2', level: 1, xp: 0 },
      { userId: null, level: 1, xp: 0 },
    ]);
  });

  it('mapeia todas as colunas preenchidas da partida, jogadores e rodadas', async () => {
    fake.tables.matches = {
      data: {
        id: 'm1',
        code: 'WXYZ',
        playlist: 'duel_1v1',
        is_ranked: true,
        region: 'EU',
        host_actor_key: 'user:host',
        status: 'playing',
        mode: 'artist',
        difficulty: 'hard',
        questions_count: 7,
        theme_candidates: [SOURCE],
        theme_votes: { a: 0, b: 1 },
        selected_source: SOURCE,
        current_round: 3,
        round_started_at: '2026-01-01T00:00:00Z',
      },
      error: null,
    };
    fake.tables.match_players = {
      data: [
        {
          actor_key: 'user:1',
          user_id: 'u1',
          display_name: 'Ana',
          avatar_url: 'http://img',
          title_id: 'champ',
          team: 1,
          mmr_before: 1000,
          mmr_after: 1020,
          tier_before: 3,
          tier_after: 4,
          div_before: 2,
          div_after: 1,
          reward_level_after: 2,
          reward_wins_after: 5,
          score: 900,
          combo: 2,
          best_combo: 4,
          correct: 6,
          fastest_ms: 1200,
          placement: 1,
          ready: true,
        },
        // Valores nulos explicitos (colunas nullable do banco) viram null.
        {
          actor_key: 'user:2',
          team: 7,
          mmr_after: null,
          tier_after: null,
          div_after: null,
          reward_level_after: null,
          reward_wins_after: null,
          fastest_ms: null,
          placement: null,
        },
      ],
      error: null,
    };
    fake.tables.match_rounds_public = {
      data: [
        {
          round_index: 2,
          track_id: 't9',
          preview_url: 'http://p',
          cover_url: 'http://c',
          kind: 'artist',
          options: ['a', 'b'],
          limit_ms: 6000,
        },
      ],
      error: null,
    };

    const bundle = await fetchMatchBundle('m1');

    expect(bundle.match).toEqual({
      id: 'm1',
      code: 'WXYZ',
      playlist: 'duel_1v1',
      isRanked: true,
      region: 'EU',
      hostActorKey: 'user:host',
      status: 'playing',
      mode: 'artist',
      difficulty: 'hard',
      questionsCount: 7,
      maxPlayers: 6,
      listed: false,
      themeCandidates: [SOURCE],
      themeVotes: { a: 0, b: 1 },
      selectedSource: SOURCE,
      currentRound: 3,
      roundStartedAt: '2026-01-01T00:00:00Z',
      settings: {},
    });
    expect(bundle.players[0]).toEqual({
      actorKey: 'user:1',
      userId: 'u1',
      displayName: 'Ana',
      avatarUrl: 'http://img',
      titleId: 'champ',
      team: 1,
      mmrBefore: 1000,
      mmrAfter: 1020,
      tierBefore: 3,
      tierAfter: 4,
      divBefore: 2,
      divAfter: 1,
      rewardLevelAfter: 2,
      rewardWinsAfter: 5,
      score: 900,
      combo: 2,
      bestCombo: 4,
      correct: 6,
      fastestMs: 1200,
      placement: 1,
      ready: true,
      level: 1,
      xp: 0,
    });
    expect(bundle.players[1]).toMatchObject({
      actorKey: 'user:2',
      team: 0, // qualquer valor diferente de 1 vira time 0
      mmrAfter: null,
      tierAfter: null,
      divAfter: null,
      rewardLevelAfter: null,
      rewardWinsAfter: null,
      fastestMs: null,
      placement: null,
    });
    expect(bundle.rounds).toEqual([
      {
        roundIndex: 2,
        trackId: 't9',
        previewUrl: 'http://p',
        coverUrl: 'http://c',
        kind: 'artist',
        options: ['a', 'b'],
        limitMs: 6000,
      },
    ]);
  });

  it('ignora theme_candidates/theme_votes com tipos invalidos', async () => {
    fake.tables.matches = {
      data: { id: 'm', theme_candidates: 'nao-e-array', theme_votes: 'nao-e-objeto' },
      error: null,
    };
    const bundle = await fetchMatchBundle('m');
    expect(bundle.match?.themeCandidates).toEqual([]);
    expect(bundle.match?.themeVotes).toEqual({});
  });
});

/* ------------------------------------------------------------------------ */
describe('submitThemeVote', () => {
  it('chama vote_match_theme com o indice escolhido', async () => {
    await submitThemeVote('m1', 'user:1', 2);
    expect(fake.rpc).toHaveBeenCalledWith('vote_match_theme', {
      p_match_id: 'm1',
      p_actor_key: 'user:1',
      p_choice_index: 2,
    });
  });
});

describe('pickWinningTheme', () => {
  const a: Source = { id: 'a', type: 'genre', name: 'A' };
  const b: Source = { id: 'b', type: 'genre', name: 'B' };
  const c: Source = { id: 'c', type: 'genre', name: 'C' };

  it('usa o tema padrao Top Hits quando nao ha candidatos', () => {
    expect(pickWinningTheme(makeMatch())).toEqual({ id: '0', type: 'chart', name: 'Top Hits', emoji: '🔝' });
  });

  it('escolhe o candidato mais votado', () => {
    const m = makeMatch({ themeCandidates: [a, b, c], themeVotes: { x: 2, y: 1, z: 2, w: 2 } });
    expect(pickWinningTheme(m)).toBe(c);
  });

  it('desempata pelo primeiro indice', () => {
    const m = makeMatch({ themeCandidates: [a, b, c], themeVotes: { x: 0, y: 1 } });
    expect(pickWinningTheme(m)).toBe(a);
  });

  it('retorna o primeiro candidato sem votos', () => {
    expect(pickWinningTheme(makeMatch({ themeCandidates: [a, b] }))).toBe(a);
  });

  it('ignora votos fora do intervalo ou nao numericos', () => {
    const m = makeMatch({
      themeCandidates: [a, b],
      themeVotes: { x: -1, y: 5, z: 'um' as unknown as number, w: 1 },
    });
    expect(pickWinningTheme(m)).toBe(b);
  });

  it('nao quebra quando o candidato vencedor e um buraco no array', () => {
    const m = makeMatch({ themeCandidates: [undefined as unknown as Source, b] });
    expect(pickWinningTheme(m)).toBeUndefined();
  });
});

/* ------------------------------------------------------------------------ */
describe('seedOnlineMatchRounds', () => {
  const tracks: Track[] = [
    {
      id: 't1',
      title: 'One',
      preview: 'http://p1',
      artist: { id: 'ar1', name: 'Artist 1' },
      album: { id: 'al1', title: 'Album 1', cover: 'http://c1' },
      rank: 1,
    },
    {
      id: 't2',
      title: 'Two',
      preview: 'http://p2',
      artist: { id: 'ar2', name: 'Artist 2' },
      album: { id: 'al2', title: 'Album 2', cover: 'http://c2' },
      rank: 2,
    },
  ];

  function setupFallback() {
    music.getTracksForSource.mockResolvedValue({ tracks, label: 'Rotulo Final' });
    music.buildQuestions.mockReturnValue({
      questions: tracks.map((track, i) => ({
        id: `q${i}`,
        track,
        kind: i === 0 ? 'title' : 'artist',
        options: ['x', 'y'],
        correctAnswer: i === 0 ? track.title : track.artist.name,
      })),
      spares: [],
    });
    music.getTrackDetails.mockImplementation(async (id: string) =>
      id === 't1' ? { albumTitle: 'Album Detalhado', year: 1999 } : {}
    );
  }

  beforeEach(() => {
    music.getTracksForSource.mockReset();
    music.buildQuestions.mockReset();
    music.getTrackDetails.mockReset();
  });

  it('ranqueada na maratona pede 60 questoes a Edge Function', async () => {
    fake.functions.invoke.mockResolvedValue({ data: { ok: true }, error: null });
    await seedOnlineMatchRounds(makeMatch({ mode: 'marathon', difficulty: 'easy', isRanked: true }), SOURCE);
    expect(fake.functions.invoke).toHaveBeenCalledWith(
      'match-create',
      expect.objectContaining({
        body: expect.objectContaining({ questionsCount: 60, mode: 'marathon' }),
      })
    );
  });

  it('ranqueada usa apenas a Edge Function match-create quando ela responde ok', async () => {
    fake.functions.invoke.mockResolvedValue({ data: { ok: true }, error: null });
    await seedOnlineMatchRounds(makeMatch({ mode: 'artist', difficulty: 'hard', isRanked: true }), SOURCE);

    expect(fake.functions.invoke).toHaveBeenCalledWith('match-create', {
      body: {
        matchId: 'm1',
        source: SOURCE,
        questionsCount: 5,
        mode: 'artist',
        limitMs: 10000,
        difficulty: 'hard',
        choices: 4,
      },
    });
    expect(music.getTracksForSource).not.toHaveBeenCalled();
    expect(fake.rpc).not.toHaveBeenCalled();
  });

  it('ranqueada nunca monta as rodadas no cliente: erro da Edge Function aborta', async () => {
    fake.functions.invoke.mockResolvedValue({ data: null, error: { message: 'edge fora do ar' } });
    await expect(seedOnlineMatchRounds(makeMatch({ isRanked: true }), SOURCE)).rejects.toThrow('edge fora do ar');
    expect(music.getTracksForSource).not.toHaveBeenCalled();
    expect(fake.rpc).not.toHaveBeenCalled();

    fake.functions.invoke.mockResolvedValue({ data: { ok: false, error: 'RANKED_SOURCE' }, error: null });
    await expect(seedOnlineMatchRounds(makeMatch({ isRanked: true }), SOURCE)).rejects.toThrow('RANKED_SOURCE');

    fake.functions.invoke.mockResolvedValue({ data: null, error: null });
    await expect(seedOnlineMatchRounds(makeMatch({ isRanked: true }), SOURCE)).rejects.toThrow('RANKED_SEED_FAILED');
  });

  it('a Edge Function recebe as alternativas pedidas pela sala', async () => {
    fake.functions.invoke.mockResolvedValue({ data: { ok: true }, error: null });
    await seedOnlineMatchRounds(makeMatch({ isRanked: true }), SOURCE, undefined, { choices: 5 });
    expect(fake.functions.invoke.mock.calls[0][1]).toMatchObject({ body: { choices: 5 } });
  });

  it('casual e amigos montam as faixas no cliente, mesmo se a Edge Function responderia ok', async () => {
    setupFallback();
    fake.functions.invoke.mockResolvedValue({ data: { ok: true }, error: null });
    const taste = {
      userId: 'u1',
      favoriteArtists: [],
      favoriteGenres: [],
      favoriteDecades: [],
      learnedAffinities: [],
      connectedPlatforms: {},
    };

    await seedOnlineMatchRounds(makeMatch({ playlist: 'private' }), SOURCE, taste);

    expect(music.getTracksForSource).toHaveBeenCalledWith(SOURCE, 'classic', taste);
    expect(fake.functions.invoke).not.toHaveBeenCalled();
    expect(fake.rpc).toHaveBeenCalledWith('seed_match_rounds', expect.objectContaining({ p_match_id: 'm1' }));
  });

  it('sala de amigos aplica 3 ou 5 alternativas quando o anfitriao pede', async () => {
    setupFallback();
    await seedOnlineMatchRounds(makeMatch({ playlist: 'private' }), SOURCE, undefined, {
      choices: 3,
    });
    expect(music.buildQuestions.mock.calls[0][1]).toMatchObject({ choices: 3 });
    await seedOnlineMatchRounds(makeMatch({ playlist: 'private' }), SOURCE, undefined, { choices: 5 });
    expect(music.buildQuestions.mock.calls[1][1]).toMatchObject({ choices: 5 });
  });

  it('sem ajustes extras as configuracoes de questoes continuam como antes (4 alternativas)', async () => {
    setupFallback();
    await seedOnlineMatchRounds(makeMatch({ playlist: 'private' }), SOURCE);
    const settings = music.buildQuestions.mock.calls[0][1] as Record<string, unknown>;
    expect(settings).not.toHaveProperty('choices');
  });

  it('modos que nao sao artist usam classic; survival usa o limite do classic', async () => {
    fake.functions.invoke.mockResolvedValue({ data: { ok: true }, error: null });
    await seedOnlineMatchRounds(makeMatch({ mode: 'survival', difficulty: 'easy' }), SOURCE);
    expect(fake.functions.invoke.mock.calls[0][1]).toMatchObject({
      body: { mode: 'classic', limitMs: 10000 },
    });

    await seedOnlineMatchRounds(makeMatch({ mode: 'complete', difficulty: 'easy' }), SOURCE);
    expect(fake.functions.invoke.mock.calls[1][1]).toMatchObject({
      body: { mode: 'classic', limitMs: 22000 },
    });
  });

  it('cai para o RPC seed_match_rounds gerando as rodadas no cliente quando a Edge Function falha', async () => {
    fake.functions.invoke.mockResolvedValue({ data: null, error: { message: 'not deployed' } });
    setupFallback();

    await seedOnlineMatchRounds(makeMatch({ mode: 'artist', difficulty: 'easy', questionsCount: 2 }), SOURCE);

    expect(music.getTracksForSource).toHaveBeenCalledWith(SOURCE, 'artist');
    expect(music.buildQuestions).toHaveBeenCalledWith(tracks, {
      mode: 'artist',
      difficulty: 'easy',
      questionsCount: 2,
      multiplayer: 'solo',
      playerNames: ['Host'],
    });
    expect(fake.rpc).toHaveBeenCalledWith('seed_match_rounds', {
      p_match_id: 'm1',
      p_actor_key: null,
      p_selected_source: { ...SOURCE, name: 'Rotulo Final' },
      p_rounds: [
        {
          trackId: 't1',
          previewUrl: 'http://p1',
          coverUrl: 'http://c1',
          kind: 'title',
          options: ['x', 'y'],
          limitMs: 10000,
          correctAnswer: 'One',
          title: 'One',
          artistName: 'Artist 1',
          albumTitle: 'Album Detalhado',
          releaseYear: '1999',
        },
        {
          trackId: 't2',
          previewUrl: 'http://p2',
          coverUrl: 'http://c2',
          kind: 'artist',
          options: ['x', 'y'],
          limitMs: 10000,
          correctAnswer: 'Artist 2',
          title: 'Two',
          artistName: 'Artist 2',
          albumTitle: 'Album 2', // sem detalhes -> usa o titulo do album da faixa
          releaseYear: '', // sem ano -> string vazia
        },
      ],
    });
  });

  it('tambem cai no fallback quando a Edge Function responde sem ok (ou sem corpo)', async () => {
    setupFallback();
    fake.functions.invoke.mockResolvedValueOnce({ data: { ok: false }, error: null });
    await seedOnlineMatchRounds(makeMatch(), SOURCE);
    expect(fake.rpc).toHaveBeenCalledTimes(1);

    fake.functions.invoke.mockResolvedValueOnce({ data: null, error: null });
    await seedOnlineMatchRounds(makeMatch(), SOURCE);
    expect(fake.rpc).toHaveBeenCalledTimes(2);
    // modo classic padrao do match
    expect(music.getTracksForSource).toHaveBeenLastCalledWith(SOURCE, 'classic');
  });

  it('se o catalogo falha e a Edge Function tambem, tenta o catalogo de novo', async () => {
    setupFallback();
    music.getTracksForSource.mockRejectedValueOnce(new Error('catalogo fora'));
    fake.functions.invoke.mockResolvedValue({ data: { ok: false }, error: null });
    await seedOnlineMatchRounds(makeMatch(), SOURCE);
    expect(music.getTracksForSource).toHaveBeenCalledTimes(2);
    expect(fake.rpc).toHaveBeenCalledTimes(1);
  });

  it('propaga o erro do RPC seed_match_rounds', async () => {
    setupFallback();
    fake.rpcHandlers.seed_match_rounds = { data: null, error: { message: 'seed falhou' } };
    await expect(seedOnlineMatchRounds(makeMatch(), SOURCE)).rejects.toThrow('seed falhou');
  });
});

/* ------------------------------------------------------------------------ */
describe('submitOnlineRoundAnswer', () => {
  const params = { matchId: 'm1', roundIndex: 2, actorKey: 'user:1', answer: 'Resposta', clientElapsedMs: 1234.6 };

  it('arredonda o tempo e normaliza a resposta do servidor', async () => {
    fake.rpcHandlers.submit_round_answer = {
      data: { points: '850', multiplier: 1.5, elapsedMs: 1200, allAnswered: 1 },
      error: null,
    };
    await expect(submitOnlineRoundAnswer(params)).resolves.toEqual({
      points: 850,
      multiplier: 1.5,
      elapsedMs: 1200,
      allAnswered: true,
    });
    expect(fake.rpc).toHaveBeenCalledWith('submit_round_answer', {
      p_match_id: 'm1',
      p_round_index: 2,
      p_actor_key: 'user:1',
      p_answer: 'Resposta',
      p_client_elapsed_ms: 1235,
    });
  });

  it('usa valores padrao quando o servidor devolve dado vazio ou nulo', async () => {
    fake.rpcHandlers.submit_round_answer = { data: {}, error: null };
    await expect(submitOnlineRoundAnswer({ ...params, answer: null })).resolves.toEqual({
      points: 0,
      multiplier: 1,
      elapsedMs: 1234.6,
      allAnswered: false,
    });
    expect(fake.rpc.mock.calls[0][1]).toMatchObject({ p_answer: null });

    fake.rpcHandlers.submit_round_answer = { data: null, error: null };
    await expect(submitOnlineRoundAnswer(params)).resolves.toMatchObject({ points: 0, allAnswered: false });
  });

  it('propaga erro do RPC', async () => {
    fake.rpcHandlers.submit_round_answer = { data: null, error: { message: 'ja respondeu' } };
    await expect(submitOnlineRoundAnswer(params)).rejects.toThrow('ja respondeu');
  });
});

describe('fetchOnlineRoundReveal', () => {
  it('devolve o payload do RPC reveal_round', async () => {
    const reveal = {
      roundIndex: 1,
      correctAnswer: 'x',
      title: 'T',
      artistName: 'A',
      albumTitle: 'AL',
      releaseYear: 2001,
      answers: [],
    };
    fake.rpcHandlers.reveal_round = { data: reveal, error: null };
    await expect(fetchOnlineRoundReveal('m1', 1)).resolves.toEqual(reveal);
    expect(fake.rpc).toHaveBeenCalledWith('reveal_round', { p_match_id: 'm1', p_round_index: 1 });
  });

  it('propaga erro do RPC', async () => {
    fake.rpcHandlers.reveal_round = { data: null, error: { message: 'ainda nao' } };
    await expect(fetchOnlineRoundReveal('m1', 1)).rejects.toThrow('ainda nao');
  });
});

describe('advanceOnlineMatchRound', () => {
  it('chama advance_match_round com a proxima rodada', async () => {
    await advanceOnlineMatchRound('m1', 4);
    expect(fake.rpc).toHaveBeenCalledWith('advance_match_round', { p_match_id: 'm1', p_next_round: 4 });
  });
});

describe('finalizeOnlineMatch', () => {
  it('devolve a lista de jogadores finalizados', async () => {
    const players = [{ actorKey: 'a' }, { actorKey: 'b' }];
    fake.rpcHandlers.finish_online_match = { data: players, error: null };
    await expect(finalizeOnlineMatch('m1')).resolves.toEqual(players);
    expect(fake.rpc).toHaveBeenCalledWith('finish_online_match', { p_match_id: 'm1' });
  });

  it('devolve lista vazia quando o retorno nao e array', async () => {
    fake.rpcHandlers.finish_online_match = { data: { foo: 1 }, error: null };
    await expect(finalizeOnlineMatch('m1')).resolves.toEqual([]);
  });

  it('propaga erro do RPC', async () => {
    fake.rpcHandlers.finish_online_match = { data: null, error: { message: 'falhou' } };
    await expect(finalizeOnlineMatch('m1')).rejects.toThrow('falhou');
  });
});

/* ------------------------------------------------------------------------ */
describe('leaveRoom', () => {
  it('chama leave_room com a partida e o autor', async () => {
    await leaveRoom('m1', 'user:1');
    expect(fake.rpc).toHaveBeenCalledWith('leave_room', { p_match_id: 'm1', p_actor_key: 'user:1' });
  });

  it('sem Supabase configurado nao faz nada', async () => {
    supabaseHolder.client = null;
    await expect(leaveRoom('m1', 'user:1')).resolves.toBeUndefined();
  });
});

describe('parseRoomSettings', () => {
  it('descarta valores invalidos e aceita so o esperado', () => {
    expect(parseRoomSettings(null)).toEqual({});
    expect(parseRoomSettings('x')).toEqual({});
    expect(parseRoomSettings({ choices: 4, hideCover: false, snippetStart: 'start', marathonSeconds: 5 })).toEqual({});
    expect(parseRoomSettings({ choices: 9, snippetStart: 'middle', marathonSeconds: 'abc' })).toEqual({});
  });

  it('le alternativas, capa, trecho e tempo da maratona', () => {
    expect(
      parseRoomSettings({ choices: 5, hideCover: true, snippetStart: 'random', marathonSeconds: 120.4 })
    ).toEqual({ choices: 5, hideCover: true, snippetStart: 'random', marathonSeconds: 120 });
    expect(parseRoomSettings({ choices: 3, snippetStart: 'chorus' })).toEqual({ choices: 3, snippetStart: 'chorus' });
  });
});

describe('listOpenRooms', () => {
  it('mapeia as salas abertas e aplica padrao quando a coluna falta', async () => {
    fake.rpcHandlers.list_open_rooms = {
      data: [
        {
          id: 'r1',
          code: 'AB12',
          host_name: 'Ana',
          mode: 'year',
          difficulty: 'hard',
          questions_count: 15,
          max_players: 8,
          player_count: 3,
        },
        { id: 2 },
      ],
      error: null,
    };
    await expect(listOpenRooms()).resolves.toEqual([
      {
        id: 'r1',
        code: 'AB12',
        hostName: 'Ana',
        mode: 'year',
        difficulty: 'hard',
        questionsCount: 15,
        maxPlayers: 8,
        playerCount: 3,
      },
      {
        id: '2',
        code: '',
        hostName: '',
        mode: 'classic',
        difficulty: 'medium',
        questionsCount: 10,
        maxPlayers: 6,
        playerCount: 1,
      },
    ]);
  });

  it('data nula vira lista vazia e erro do RPC sobe', async () => {
    fake.rpcHandlers.list_open_rooms = { data: null, error: null };
    await expect(listOpenRooms()).resolves.toEqual([]);
    fake.rpcHandlers.list_open_rooms = { data: null, error: { message: 'lista falhou' } };
    await expect(listOpenRooms()).rejects.toThrow('lista falhou');
  });
});
