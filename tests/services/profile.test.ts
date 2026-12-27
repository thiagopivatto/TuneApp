import { createFakeSupabase, FakeSupabase } from '../helpers/g3-fakeSupabase';
import type { GameSummary } from '../../src/game/summary';
import type { MusicTaste, LearnedAffinity, UserProfile } from '../../src/types/online';
import type { Source } from '../../src/types/game';

const holder = vi.hoisted(() => ({ client: null as unknown }));

vi.mock('../../src/lib/supabase', () => ({
  get supabase() {
    return holder.client;
  },
  isSupabaseConfigured: true,
}));

import {
  AVATAR_PRESETS,
  BANNER_PRESETS,
  TITLE_IDS,
  bannerGradient,
  isTitleUnlocked,
  buildTasteCandidates,
  computeUpdatedAffinities,
  createDefaultRating,
  createDefaultRatingsMap,
  createEmptyTaste,
  artistNote,
  fetchFriendsList,
  fetchLeaderboard,
  fetchPublicProfile,
  fetchUserProfileBundle,
  loadLocalTaste,
  migrateLocalProgressIfNeeded,
  respondToFriendRequest,
  saveCloudMusicTaste,
  saveLocalTaste,
  searchProfiles,
  sendFriendRequest,
  updateCloudProfile,
} from '../../src/services/profile';

let fake: FakeSupabase;

function useFake(): void {
  fake = createFakeSupabase();
  holder.client = fake.client;
}

function useNoSupabase(): void {
  holder.client = null;
}

beforeEach(() => {
  useFake();
});

function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: 'u1',
    username: 'player',
    displayName: 'Player',
    friendCode: 'TUNE-0001',
    avatarUrl: '🎧',
    bannerId: 'cyber_wave',
    titleId: 'rookie_listener',
    bio: '',
    region: 'SA',
    country: 'BR',
    xp: 0,
    level: 1,
    gamesPlayed: 0,
    wins: 0,
    fastestMs: null,
    bestCombo: 0,
    achievements: [],
    createdAt: '2024-01-01T00:00:00.000Z',
    ...overrides,
  };
}

const artistSrc = (id: string, name = `Artista ${id}`): Source => ({ id, type: 'artist', name });
const genreSrc = (id: string, name = `Genero ${id}`): Source => ({ id, type: 'genre', name });

describe('constantes de apresentacao', () => {
  it('expoe avatares, banners e titulos nao vazios e sem duplicidade', () => {
    expect(AVATAR_PRESETS.length).toBeGreaterThan(0);
    expect(new Set(AVATAR_PRESETS).size).toBe(AVATAR_PRESETS.length);
    expect(new Set(BANNER_PRESETS.map((b) => b.id)).size).toBe(BANNER_PRESETS.length);
    expect(TITLE_IDS[0]).toBe('rookie_listener');
    expect(TITLE_IDS).toContain('supersonic_legend');
  });

  it('isTitleUnlocked exige a conquista correspondente', () => {
    expect(isTitleUnlocked('rookie_listener', ['first_game'])).toBe(true);
    expect(isTitleUnlocked('rookie_listener', [])).toBe(false);
    expect(isTitleUnlocked('titulo_desconhecido', ['first_game'])).toBe(false);
  });

  it('bannerGradient devolve o gradiente do banner conhecido', () => {
    expect(bannerGradient('neon_sunset')).toBe(BANNER_PRESETS[1].gradient);
  });

  it('bannerGradient cai no primeiro banner quando o id e desconhecido', () => {
    expect(bannerGradient('nao_existe')).toBe(BANNER_PRESETS[0].gradient);
  });
});

describe('fabricas padrao', () => {
  it('createEmptyTaste usa "guest" por padrao e aceita um userId', () => {
    expect(createEmptyTaste()).toEqual({
      userId: 'guest',
      favoriteArtists: [],
      favoriteGenres: [],
      favoriteDecades: [],
      learnedAffinities: [],
      connectedPlatforms: {},
    });
    expect(createEmptyTaste('abc').userId).toBe('abc');
  });

  it('createDefaultRating cria o rating inicial da playlist', () => {
    expect(createDefaultRating('u1', 'arena_ffa')).toEqual({
      userId: 'u1',
      playlist: 'arena_ffa',
      season: 1,
      mmr: 600,
      peakMmr: 600,
      sigma: 8.333,
      matchesPlayed: 0,
      wins: 0,
      losses: 0,
      winStreak: 0,
      tier: 0,
      division: 0,
      seasonRewardLevel: 0,
      seasonRewardWins: 0,
    });
  });

  it('createDefaultRatingsMap cobre todas as playlists (com e sem userId)', () => {
    const map = createDefaultRatingsMap('u9');
    expect(Object.keys(map)).toEqual(['duel_1v1', 'doubles_2v2', 'arena_ffa']);
    expect(map.duel_1v1.userId).toBe('u9');
    expect(map.doubles_2v2.playlist).toBe('doubles_2v2');
    expect(createDefaultRatingsMap().arena_ffa.userId).toBe('guest');
  });
});

describe('gosto musical local', () => {
  it('loadLocalTaste devolve vazio quando nada foi salvo', () => {
    expect(loadLocalTaste()).toEqual(createEmptyTaste('guest'));
  });

  it('saveLocalTaste + loadLocalTaste fazem o round-trip e mesclam com o padrao', () => {
    saveLocalTaste({ ...createEmptyTaste('x'), favoriteDecades: ['1990'] });
    const loaded = loadLocalTaste();
    expect(loaded.favoriteDecades).toEqual(['1990']);
    expect(loaded.userId).toBe('x');
    expect(loaded.favoriteArtists).toEqual([]);
  });

  it('loadLocalTaste preenche campos ausentes com o padrao', () => {
    localStorage.setItem('tuneapp.taste.v1', JSON.stringify({ favoriteDecades: ['1980'] }));
    expect(loadLocalTaste()).toEqual({ ...createEmptyTaste('guest'), favoriteDecades: ['1980'] });
  });

  it('loadLocalTaste ignora JSON invalido', () => {
    localStorage.setItem('tuneapp.taste.v1', '{quebrado');
    expect(loadLocalTaste()).toEqual(createEmptyTaste('guest'));
  });

  it('saveLocalTaste engole erros de armazenamento', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(() => saveLocalTaste(createEmptyTaste())).not.toThrow();
    spy.mockRestore();
  });
});

describe('fetchUserProfileBundle / fetchPublicProfile', () => {
  it('sem supabase devolve perfil nulo, ratings padrao e gosto local', async () => {
    useNoSupabase();
    saveLocalTaste({ ...createEmptyTaste('guest'), favoriteDecades: ['2000'] });
    const bundle = await fetchUserProfileBundle('u1');
    expect(bundle.profile).toBeNull();
    expect(bundle.ratings).toEqual(createDefaultRatingsMap('u1'));
    expect(bundle.taste.favoriteDecades).toEqual(['2000']);
  });

  it('mapeia perfil, ratings e gosto vindos do banco', async () => {
    fake.enqueue(
      'profiles',
      {
        data: {
          id: 'u1',
          username: 'ana',
          display_name: 'Ana',
          friend_code: 'TUNE-1234',
          avatar_url: '🎸',
          banner_id: 'neon_sunset',
          title_id: 'speed_demon',
          bio: 'oi',
          region: 'EU',
          country: 'PT',
          xp: '150',
          level: 3,
          games_played: 10,
          wins: 4,
          fastest_ms: 1200,
          best_combo: 7,
          achievements: ['a', 'b'],
          created_at: '2024-02-02T00:00:00.000Z',
        },
      }
    );
    fake.enqueue('player_ratings', {
      data: [
        {
          user_id: 'u1',
          playlist: 'duel_1v1',
          season: 1,
          mmr: 900,
          peak_mmr: 950,
          sigma: 7,
          matches_played: 12,
          wins: 8,
          losses: 4,
          win_streak: 2,
          tier: 5,
          division: 2,
          season_reward_level: 1,
          season_reward_wins: 3,
        },
        { user_id: 'u1', playlist: 'ranking_invalido', mmr: 1 },
      ],
    });
    fake.enqueue('music_taste', {
      data: {
        favorite_artists: [artistSrc('1')],
        favorite_genres: [genreSrc('2')],
        favorite_decades: ['1990'],
        learned_affinities: [{ key: 'artist:1' }],
        connected_platforms: { spotify: { platform: 'spotify' } },
        updated_at: '2024-03-03T00:00:00.000Z',
      },
    });

    const bundle = await fetchUserProfileBundle('u1');

    expect(bundle.profile).toEqual({
      id: 'u1',
      username: 'ana',
      displayName: 'Ana',
      friendCode: 'TUNE-1234',
      avatarUrl: '🎸',
      bannerId: 'neon_sunset',
      titleId: 'speed_demon',
      bio: 'oi',
      region: 'EU',
      country: 'PT',
      xp: 150,
      level: 3,
      gamesPlayed: 10,
      wins: 4,
      fastestMs: 1200,
      bestCombo: 7,
      achievements: ['a', 'b'],
      createdAt: '2024-02-02T00:00:00.000Z',
      isAdmin: false,
      banned: false,
    });
    expect(bundle.ratings.duel_1v1).toEqual({
      userId: 'u1',
      playlist: 'duel_1v1',
      season: 1,
      mmr: 900,
      peakMmr: 950,
      sigma: 7,
      matchesPlayed: 12,
      wins: 8,
      losses: 4,
      winStreak: 2,
      tier: 5,
      division: 2,
      seasonRewardLevel: 1,
      seasonRewardWins: 3,
    });
    // Playlist desconhecida e ignorada; as demais permanecem padrao.
    expect(Object.keys(bundle.ratings)).toEqual(['duel_1v1', 'doubles_2v2', 'arena_ffa']);
    expect(bundle.ratings.arena_ffa).toEqual(createDefaultRating('u1', 'arena_ffa'));
    expect(bundle.taste).toEqual({
      userId: 'u1',
      favoriteArtists: [artistSrc('1')],
      favoriteGenres: [genreSrc('2')],
      favoriteDecades: ['1990'],
      learnedAffinities: [{ key: 'artist:1' }],
      connectedPlatforms: { spotify: { platform: 'spotify' } },
      updatedAt: '2024-03-03T00:00:00.000Z',
    });

    const [profileCall] = fake.callsFor('profiles');
    expect(fake.opArgs(profileCall, 'eq')).toEqual(['id', 'u1']);
    const [ratingCall] = fake.callsFor('player_ratings');
    expect(fake.opsOf(ratingCall, 'eq')).toEqual([
      ['user_id', 'u1'],
      ['season', 1],
    ]);
  });

  it('aplica defaults quando as linhas vem quase vazias (nome vem do username)', async () => {
    fake.enqueue('profiles', { data: { id: 'u2', username: 'bob', fastest_ms: undefined } });
    fake.enqueue('player_ratings', { data: [{ user_id: 'u2', playlist: 'arena_ffa' }] });
    fake.enqueue('music_taste', {
      data: { favorite_artists: 'x', favorite_genres: null, favorite_decades: 1, learned_affinities: {}, connected_platforms: 'str' },
    });
    vi.spyOn(Intl, 'DateTimeFormat').mockReturnValue({
      resolvedOptions: () => ({ timeZone: 'Europe/Paris' }),
    } as unknown as Intl.DateTimeFormat);

    const bundle = await fetchUserProfileBundle('u2');

    expect(bundle.profile).toMatchObject({
      id: 'u2',
      username: 'bob',
      displayName: 'bob',
      friendCode: 'TUNE-0000',
      avatarUrl: '🎧',
      bannerId: 'cyber_wave',
      titleId: 'rookie_listener',
      bio: '',
      region: 'EU',
      country: 'BR',
      xp: 0,
      level: 1,
      gamesPlayed: 0,
      wins: 0,
      fastestMs: null,
      bestCombo: 0,
      achievements: [],
    });
    expect(typeof bundle.profile?.createdAt).toBe('string');
    expect(bundle.ratings.arena_ffa).toEqual(createDefaultRating('u2', 'arena_ffa'));
    expect(bundle.taste).toEqual({
      userId: 'u2',
      favoriteArtists: [],
      favoriteGenres: [],
      favoriteDecades: [],
      learnedAffinities: [],
      connectedPlatforms: {},
      updatedAt: undefined,
    });
  });

  it('usa "Player"/"player" quando nem display_name nem username existem e fastest_ms nulo', async () => {
    fake.enqueue('profiles', { data: { id: 'u3', fastest_ms: null } });
    const bundle = await fetchUserProfileBundle('u3');
    expect(bundle.profile).toMatchObject({ username: 'player', displayName: 'Player', fastestMs: null });
  });

  it('trata dados nulos / nao-array: perfil nulo, ratings padrao, gosto vazio', async () => {
    fake.enqueue('player_ratings', { data: null });
    const bundle = await fetchUserProfileBundle('u1');
    expect(bundle.profile).toBeNull();
    expect(bundle.ratings).toEqual(createDefaultRatingsMap('u1'));
    expect(bundle.taste).toEqual(createEmptyTaste('u1'));
  });

  it('fetchPublicProfile delega para fetchUserProfileBundle', async () => {
    useNoSupabase();
    const bundle = await fetchPublicProfile('u7');
    expect(bundle.profile).toBeNull();
    expect(bundle.ratings.duel_1v1.userId).toBe('u7');
  });
});

describe('updateCloudProfile', () => {
  it('sem supabase devolve null', async () => {
    useNoSupabase();
    await expect(updateCloudProfile('u1', { bio: 'x' })).resolves.toBeNull();
  });

  it('traduz todos os campos para colunas e normaliza username/displayName/bio', async () => {
    fake.enqueue('profiles', { data: { id: 'u1', username: 'ana', display_name: 'Ana' } });
    const result = await updateCloudProfile('u1', {
      username: '  AnA ',
      displayName: '  Ana Maria ',
      avatarUrl: '🎸',
      bannerId: 'neon_sunset',
      titleId: 'hit_hunter',
      bio: 'b'.repeat(200),
      region: 'NA',
      country: 'US',
      achievements: ['x'],
    });

    expect(result?.username).toBe('ana');
    const [call] = fake.callsFor('profiles');
    const patch = fake.opArgs(call, 'update')?.[0] as Record<string, unknown>;
    expect(patch).toEqual({
      updated_at: expect.any(String),
      username: 'ana',
      display_name: 'Ana Maria',
      avatar_url: '🎸',
      banner_id: 'neon_sunset',
      title_id: 'hit_hunter',
      bio: 'b'.repeat(120),
      region: 'NA',
      country: 'US',
      achievements: ['x'],
    });
    expect(fake.opArgs(call, 'eq')).toEqual(['id', 'u1']);
    expect(fake.opArgs(call, 'select')).toEqual(['*']);
  });

  it('com patch vazio envia apenas updated_at e devolve null se nao houver linha', async () => {
    const result = await updateCloudProfile('u1', {});
    expect(result).toBeNull();
    const [call] = fake.callsFor('profiles');
    expect(fake.opArgs(call, 'update')?.[0]).toEqual({ updated_at: expect.any(String) });
  });

  it('propaga o erro do banco como Error', async () => {
    fake.enqueue('profiles', { error: { message: 'username duplicado' } });
    await expect(updateCloudProfile('u1', { username: 'x' })).rejects.toThrow('username duplicado');
  });
});

describe('saveCloudMusicTaste', () => {
  const taste: MusicTaste = {
    ...createEmptyTaste('u1'),
    favoriteArtists: [artistSrc('1')],
    favoriteDecades: ['1990'],
  };

  it('sem supabase salva apenas localmente', async () => {
    useNoSupabase();
    await saveCloudMusicTaste('u1', taste);
    expect(loadLocalTaste().favoriteDecades).toEqual(['1990']);
    expect(fake.client.from).not.toHaveBeenCalled();
  });

  it('com supabase salva local e faz upsert em music_taste', async () => {
    await saveCloudMusicTaste('u1', taste);
    expect(loadLocalTaste().favoriteArtists).toEqual([artistSrc('1')]);
    const [call] = fake.callsFor('music_taste');
    expect(fake.opArgs(call, 'upsert')?.[0]).toEqual({
      user_id: 'u1',
      favorite_artists: [artistSrc('1')],
      favorite_genres: [],
      favorite_decades: ['1990'],
      learned_affinities: [],
      connected_platforms: {},
      updated_at: expect.any(String),
    });
  });
});

describe('migrateLocalProgressIfNeeded', () => {
  function setProgress(partial: Record<string, unknown>): void {
    localStorage.setItem('tuneapp.progress.v1', JSON.stringify(partial));
  }

  it('sem supabase nao faz nada', async () => {
    useNoSupabase();
    setProgress({ gamesPlayed: 3 });
    await migrateLocalProgressIfNeeded('u1', makeProfile());
    expect(localStorage.getItem('tuneapp.migrated.u1')).toBeNull();
  });

  it('nao migra duas vezes (flag ja gravada)', async () => {
    localStorage.setItem('tuneapp.migrated.u1', '1');
    setProgress({ gamesPlayed: 3 });
    await migrateLocalProgressIfNeeded('u1', makeProfile());
    expect(fake.client.from).not.toHaveBeenCalled();
  });

  it('sem nada para migrar apenas grava a flag', async () => {
    await migrateLocalProgressIfNeeded('u1', makeProfile());
    expect(localStorage.getItem('tuneapp.migrated.u1')).toBe('1');
    expect(fake.client.from).not.toHaveBeenCalled();
  });

  it('migra progresso local para perfil zerado (fastestMs local, perfil sem registro)', async () => {
    setProgress({
      gamesPlayed: 4,
      totalScore: 5000,
      bestCombo: 6,
      fastestMs: 900,
      achievements: ['b', 'c'],
    });
    await migrateLocalProgressIfNeeded('u1', makeProfile({ achievements: ['a', 'b'] }));

    const [call] = fake.callsFor('profiles');
    expect(fake.opArgs(call, 'update')?.[0]).toEqual({
      xp: 1000,
      level: 3,
      games_played: 4,
      best_combo: 6,
      fastest_ms: 900,
      achievements: ['a', 'b', 'c'],
    });
    expect(fake.opArgs(call, 'eq')).toEqual(['id', 'u1']);
    expect(localStorage.getItem('tuneapp.migrated.u1')).toBe('1');
    // Sem recentes/gosto: nao toca em music_taste.
    expect(fake.callsFor('music_taste')).toHaveLength(0);
  });

  it('mantem maiores valores do perfil e fastestMs menor do perfil', async () => {
    setProgress({ gamesPlayed: 1, totalScore: 100, bestCombo: 1, fastestMs: 2000 });
    await migrateLocalProgressIfNeeded(
      'u1',
      makeProfile({ xp: 500, level: 9, bestCombo: 5, fastestMs: 800 })
    );
    const [call] = fake.callsFor('profiles');
    expect(fake.opArgs(call, 'update')?.[0]).toMatchObject({
      xp: 500,
      level: 9,
      best_combo: 5,
      fastest_ms: 800,
    });
  });

  it('usa fastestMs local quando for menor que o do perfil', async () => {
    setProgress({ gamesPlayed: 1, fastestMs: 500 });
    await migrateLocalProgressIfNeeded('u1', makeProfile({ fastestMs: 800 }));
    const [call] = fake.callsFor('profiles');
    expect(fake.opArgs(call, 'update')?.[0]).toMatchObject({ fastest_ms: 500 });
  });

  it('sem fastestMs local usa o do perfil', async () => {
    setProgress({ gamesPlayed: 1, fastestMs: null });
    await migrateLocalProgressIfNeeded('u1', makeProfile({ fastestMs: 800 }));
    const [call] = fake.callsFor('profiles');
    expect(fake.opArgs(call, 'update')?.[0]).toMatchObject({ fastest_ms: 800 });
  });

  it('nao atualiza perfil que ja tem partidas', async () => {
    setProgress({ gamesPlayed: 4 });
    await migrateLocalProgressIfNeeded('u1', makeProfile({ gamesPlayed: 2 }));
    expect(fake.callsFor('profiles')).toHaveLength(0);
  });

  it('mescla gosto da nuvem + local + recentes (dedupe, limites, afinidades da nuvem)', async () => {
    setProgress({
      gamesPlayed: 0,
      recents: [artistSrc('r1'), genreSrc('g9'), { id: 's', type: 'playlist', name: 'PL' }],
    });
    saveLocalTaste({
      ...createEmptyTaste('guest'),
      favoriteArtists: [artistSrc('a2'), artistSrc('a1')],
      favoriteGenres: [genreSrc('g1')],
      favoriteDecades: ['1990', '2000'],
      learnedAffinities: [{ key: 'artist:local' } as LearnedAffinity],
    });
    fake.enqueue('music_taste', {
      data: {
        favorite_artists: [artistSrc('a1')],
        favorite_genres: [genreSrc('g1')],
        favorite_decades: ['1990'],
        learned_affinities: [{ key: 'artist:cloud' }],
      },
    });

    await migrateLocalProgressIfNeeded('u1', makeProfile());

    const upsert = fake.callsFor('music_taste')[1];
    const payload = fake.opArgs(upsert, 'upsert')?.[0] as Record<string, unknown>;
    expect(payload.user_id).toBe('u1');
    expect((payload.favorite_artists as Source[]).map((s) => s.id)).toEqual(['a1', 'a2', 'r1']);
    expect((payload.favorite_genres as Source[]).map((s) => s.id)).toEqual(['g1', 'g9']);
    expect(payload.favorite_decades).toEqual(['1990', '2000']);
    expect(payload.learned_affinities).toEqual([{ key: 'artist:cloud' }]);
  });

  it('sem gosto na nuvem usa afinidades locais e limita artistas a 24 e generos a 16', async () => {
    const manyArtists = Array.from({ length: 30 }, (_, i) => artistSrc(`a${i}`));
    const manyGenres = Array.from({ length: 20 }, (_, i) => genreSrc(`g${i}`));
    saveLocalTaste({
      ...createEmptyTaste('guest'),
      favoriteArtists: manyArtists,
      favoriteGenres: manyGenres,
      learnedAffinities: [{ key: 'genre:1' } as LearnedAffinity],
    });

    await migrateLocalProgressIfNeeded('u1', makeProfile());

    const payload = fake.opArgs(fake.callsFor('music_taste')[1], 'upsert')?.[0] as Record<string, unknown>;
    expect(payload.favorite_artists).toHaveLength(24);
    expect(payload.favorite_genres).toHaveLength(16);
    expect(payload.learned_affinities).toEqual([{ key: 'genre:1' }]);
  });

  it.each([
    ['somente generos recentes', { recents: [genreSrc('g1')] }, undefined],
    ['somente artistas locais', {}, { favoriteArtists: [artistSrc('a1')] }],
    ['somente generos locais', {}, { favoriteGenres: [genreSrc('g1')] }],
  ])('dispara o merge de gosto com %s', async (_label, progress, taste) => {
    setProgress(progress);
    if (taste) saveLocalTaste({ ...createEmptyTaste('guest'), ...taste });
    await migrateLocalProgressIfNeeded('u1', makeProfile());
    expect(fake.callsFor('music_taste')).toHaveLength(2);
  });
});

describe('computeUpdatedAffinities', () => {
  type Answer = { correct: boolean; elapsedMs: number };
  function makeSummary(
    rounds: { artistId: number; artistName: string; cover?: string; answer?: Answer }[],
    source: Source
  ): GameSummary {
    return {
      session: { source },
      history: rounds.map((r) => ({
        answers: r.answer ? [r.answer] : [],
        question: {
          track: { artist: { id: r.artistId, name: r.artistName }, album: { cover: r.cover } },
        },
      })),
    } as unknown as GameSummary;
  }

  it('cria afinidades de artista a partir de respostas (acerto rapido e erro)', () => {
    const summary = makeSummary(
      [
        { artistId: 1, artistName: 'Queen', cover: 'c1.jpg', answer: { correct: true, elapsedMs: 2000 } },
        { artistId: 2, artistName: 'ABBA', cover: 'c2.jpg', answer: { correct: false, elapsedMs: 5000 } },
      ],
      artistSrc('99')
    );
    const out = computeUpdatedAffinities(summary, createEmptyTaste('u1'));

    expect(out.learnedAffinities).toEqual([
      // weight: 1.2 + max(0.2, (12000-2000)/10000 = 1) = 2.2
      { key: 'artist:1', name: 'Queen', type: 'artist', image: 'c1.jpg', plays: 1, correct: 1, avgMs: 2000, weight: 2.2 },
      // erro: peso 0.25
      { key: 'artist:2', name: 'ABBA', type: 'artist', image: 'c2.jpg', plays: 1, correct: 0, avgMs: 5000, weight: 0.25 },
    ]);
  });

  it('acerto lento recebe o bonus minimo de 0.2 (tempo acima do limite e truncado)', () => {
    const summary = makeSummary(
      [{ artistId: 1, artistName: 'Queen', answer: { correct: true, elapsedMs: 20000 } }],
      artistSrc('99')
    );
    const out = computeUpdatedAffinities(summary, createEmptyTaste('u1'));
    expect(out.learnedAffinities[0].weight).toBe(1.4);
    expect(out.learnedAffinities[0].image).toBeUndefined();
  });

  it('acumula sobre afinidade existente, preservando imagem anterior e media de tempo', () => {
    const current: MusicTaste = {
      ...createEmptyTaste('u1'),
      learnedAffinities: [
        { key: 'artist:1', name: 'Queen', type: 'artist', image: 'old.jpg', plays: 2, correct: 1, avgMs: 3000, weight: 1 },
      ],
    };
    const summary = makeSummary(
      [{ artistId: 1, artistName: 'Queen', answer: { correct: true, elapsedMs: 6000 } }],
      artistSrc('99')
    );
    const out = computeUpdatedAffinities(summary, current);

    expect(out.learnedAffinities).toEqual([
      // avg = round((3000*2+6000)/3) = 4000; weight = 1 + 1.2 + 0.6 = 2.8
      { key: 'artist:1', name: 'Queen', type: 'artist', image: 'old.jpg', plays: 3, correct: 2, avgMs: 4000, weight: 2.8 },
    ]);
    // Nao muta o objeto original.
    expect(current.learnedAffinities[0].plays).toBe(2);
  });

  it('em fonte de genero tambem acumula afinidade do genero e ignora rodadas sem resposta', () => {
    const summary = makeSummary(
      [
        { artistId: 1, artistName: 'Queen', answer: { correct: true, elapsedMs: 12000 } },
        { artistId: 2, artistName: 'Sem resposta' },
      ],
      { id: '152', type: 'genre', name: 'Rock', image: 'rock.jpg' }
    );
    const out = computeUpdatedAffinities(summary, createEmptyTaste('u1'));
    const keys = out.learnedAffinities.map((a) => a.key).sort();
    expect(keys).toEqual(['artist:1', 'genre:152']);
    const genre = out.learnedAffinities.find((a) => a.key === 'genre:152');
    expect(genre).toMatchObject({ name: 'Rock', type: 'genre', image: 'rock.jpg', plays: 1, correct: 1 });
  });

  it('ordena por peso e limita a 18 afinidades', () => {
    const rounds = Array.from({ length: 25 }, (_, i) => ({
      artistId: i,
      artistName: `A${i}`,
      answer: { correct: i % 2 === 0, elapsedMs: 3000 },
    }));
    const out = computeUpdatedAffinities(makeSummary(rounds, artistSrc('99')), createEmptyTaste('u1'));
    expect(out.learnedAffinities).toHaveLength(18);
    const weights = out.learnedAffinities.map((a) => a.weight);
    expect(weights).toEqual([...weights].sort((a, b) => b - a));
  });
});

describe('buildTasteCandidates', () => {
  it('une favoritos e afinidades, deduplica e limita a 4', () => {
    const taste: MusicTaste = {
      ...createEmptyTaste('u1'),
      favoriteArtists: [artistSrc('1'), artistSrc('1')],
      favoriteGenres: [genreSrc('2')],
      learnedAffinities: [
        { key: 'artist:1', name: 'dup', type: 'artist', plays: 1, correct: 1, avgMs: 1, weight: 1 },
        { key: 'artist:3', name: 'Tres', type: 'artist', image: 't.jpg', plays: 1, correct: 1, avgMs: 1, weight: 1 },
        { key: 'genre:4', name: 'Quatro', type: 'genre', plays: 1, correct: 1, avgMs: 1, weight: 1 },
        { key: 'artist:5', name: 'Cinco', type: 'artist', plays: 1, correct: 1, avgMs: 1, weight: 1 },
        { key: 'artist:6', name: 'Seis', type: 'artist', plays: 1, correct: 1, avgMs: 1, weight: 1 },
      ],
    };
    const out = buildTasteCandidates(taste);
    expect(out.map((s) => `${s.type}:${s.id}`)).toEqual(['artist:1', 'genre:2', 'artist:3', 'genre:4']);
    expect(out[2]).toEqual({ id: '3', type: 'artist', name: 'Tres', image: 't.jpg' });
  });

  it('usa a chave inteira quando ela nao tem ":" e descarta ids vazios', () => {
    const taste: MusicTaste = {
      ...createEmptyTaste('u1'),
      favoriteArtists: [{ id: '', type: 'artist', name: 'vazio' }],
      learnedAffinities: [
        { key: 'semdoispontos', name: 'X', type: 'artist', plays: 1, correct: 1, avgMs: 1, weight: 1 },
        { key: 'artist:', name: 'Y', type: 'artist', plays: 1, correct: 1, avgMs: 1, weight: 1 },
      ],
    };
    const out = buildTasteCandidates(taste);
    expect(out).toEqual([{ id: 'semdoispontos', type: 'artist', name: 'X', image: undefined }]);
  });

  it('gosto vazio gera lista vazia', () => {
    expect(buildTasteCandidates(createEmptyTaste('u1'))).toEqual([]);
  });
});

describe('fetchLeaderboard', () => {
  const row = (id: string, region: string | undefined, extra: Record<string, unknown> = {}) => ({
    user_id: id,
    mmr: 1000,
    tier: 3,
    division: 2,
    wins: 5,
    matches_played: 9,
    profiles: region === undefined ? undefined : { display_name: `N${id}`, username: `u${id}`, avatar_url: '🎸', region },
    ...extra,
  });

  it('sem supabase devolve lista vazia', async () => {
    useNoSupabase();
    await expect(fetchLeaderboard('duel_1v1', 'GLOBAL')).resolves.toEqual([]);
  });

  it('dados nao-array devolvem lista vazia', async () => {
    fake.enqueue('player_ratings', { data: null });
    await expect(fetchLeaderboard('duel_1v1', 'GLOBAL')).resolves.toEqual([]);
  });

  it('GLOBAL mapeia linhas, ranqueia e consulta com os filtros corretos', async () => {
    fake.enqueue('player_ratings', { data: [row('1', 'EU'), row('2', 'SA')] });
    const out = await fetchLeaderboard('arena_ffa', 'GLOBAL');
    expect(out).toEqual([
      {
        rank: 1,
        userId: '1',
        displayName: 'N1',
        username: 'u1',
        avatarUrl: '🎸',
        region: 'EU',
        mmr: 1000,
        tier: 3,
        division: 2,
        wins: 5,
        matchesPlayed: 9,
        level: 1,
        xp: 0,
      },
      expect.objectContaining({ rank: 2, userId: '2', region: 'SA' }),
    ]);
    const [call] = fake.callsFor('player_ratings');
    expect(fake.opsOf(call, 'eq')).toEqual([
      ['playlist', 'arena_ffa'],
      ['season', 1],
    ]);
    expect(fake.opArgs(call, 'gt')).toEqual(['matches_played', 0]);
    expect(fake.opArgs(call, 'order')).toEqual(['mmr', { ascending: false }]);
    expect(fake.opArgs(call, 'limit')).toEqual([40]);
  });

  it('filtra por regiao ignorando linhas sem perfil', async () => {
    fake.enqueue('player_ratings', { data: [row('1', 'EU'), row('2', 'SA'), row('3', undefined)] });
    const out = await fetchLeaderboard('duel_1v1', 'EU');
    expect(out.map((r) => r.userId)).toEqual(['1']);
  });

  it('usa defaults para perfil/valores ausentes e limita a 20 linhas', async () => {
    const empty = { user_id: 'x', profiles: undefined };
    fake.enqueue('player_ratings', { data: [empty, ...Array.from({ length: 30 }, (_, i) => row(`${i}`, 'SA'))] });
    const out = await fetchLeaderboard('duel_1v1', 'GLOBAL');
    expect(out).toHaveLength(20);
    expect(out[0]).toEqual({
      rank: 1,
      userId: 'x',
      displayName: 'Player',
      username: 'player',
      avatarUrl: '🎧',
      region: 'SA',
      mmr: 600,
      tier: 0,
      division: 0,
      wins: 0,
      matchesPlayed: 0,
      level: 1,
      xp: 0,
    });
  });
});

describe('fetchFriendsList', () => {
  it('sem supabase devolve lista vazia', async () => {
    useNoSupabase();
    await expect(fetchFriendsList('u1')).resolves.toEqual([]);
  });

  it.each([[null], [[]]])('sem amizades (%j) devolve vazio sem buscar perfis', async (data) => {
    fake.enqueue('friendships', { data });
    await expect(fetchFriendsList('u1')).resolves.toEqual([]);
    expect(fake.callsFor('profiles')).toHaveLength(0);
  });

  it('resolve o outro lado da amizade e o status em cada direcao', async () => {
    fake.enqueue('friendships', {
      data: [
        { id: 'f1', requester_id: 'u1', addressee_id: 'p2', status: 'accepted' },
        { id: 'f2', requester_id: 'p3', addressee_id: 'u1', status: 'accepted' },
        { id: 'f3', requester_id: 'u1', addressee_id: 'p4', status: 'pending' },
        { id: 'f4', requester_id: 'p5', addressee_id: 'u1', status: 'pending' },
        { id: 'f5', requester_id: 'p6', addressee_id: 'u1', status: 'pending' },
      ],
    });
    fake.enqueue('profiles', {
      data: [{ id: 'p2' }, { id: 'p3' }, { id: 'p4' }, { id: 'p5' }],
    });

    const out = await fetchFriendsList('u1');

    expect(out.map((f) => [f.friendshipId, f.status, f.profile.id, f.presence])).toEqual([
      ['f1', 'accepted', 'p2', 'offline'],
      ['f2', 'accepted', 'p3', 'offline'],
      ['f3', 'pending_outgoing', 'p4', 'offline'],
      ['f4', 'pending_incoming', 'p5', 'offline'],
    ]);
    const [friendCall] = fake.callsFor('friendships');
    expect(fake.opArgs(friendCall, 'or')).toEqual(['requester_id.eq.u1,addressee_id.eq.u1']);
    const [profCall] = fake.callsFor('profiles');
    expect(fake.opArgs(profCall, 'in')).toEqual(['id', ['p2', 'p3', 'p4', 'p5', 'p6']]);
  });

  it('tolera lista de perfis nula', async () => {
    fake.enqueue('friendships', { data: [{ id: 'f1', requester_id: 'u1', addressee_id: 'p2', status: 'accepted' }] });
    fake.enqueue('profiles', { data: null });
    await expect(fetchFriendsList('u1')).resolves.toEqual([]);
  });

  it('escolhe o melhor rank do amigo entre as filas', async () => {
    fake.enqueue('friendships', { data: [{ id: 'f1', requester_id: 'u1', addressee_id: 'p2', status: 'accepted' }] });
    fake.enqueue('profiles', { data: [{ id: 'p2' }] });
    fake.enqueue('player_ratings', {
      data: [
        { user_id: 'p2', tier: 2, division: 1, mmr: 800 },
        { user_id: 'p2', tier: 2, division: 3, mmr: 950 },
        { user_id: 'p2', tier: 1, division: 4, mmr: 2000 },
        { user_id: 'p2' },
        {},
      ],
    });
    const [friend] = await fetchFriendsList('u1');
    expect(friend.tier).toBe(2);
    expect(friend.division).toBe(3);
    expect(friend.mmr).toBe(950);
  });
});

describe('artistNote', () => {
  it('sem partidas a nota e zero', () => {
    expect(artistNote(0, 0)).toBe(0);
    expect(artistNote(-1, 3)).toBe(0);
  });

  it('acerto pesa mais e o volume sobe ate o teto', () => {
    expect(artistNote(1, 1)).toBe(73);
    expect(artistNote(10, 5)).toBe(65);
    expect(artistNote(20, 20)).toBe(100);
  });
});

describe('sendFriendRequest', () => {
  it('sem supabase lanca SUPABASE_NOT_CONFIGURED', async () => {
    useNoSupabase();
    await expect(sendFriendRequest('u1', 'ana')).rejects.toThrow('SUPABASE_NOT_CONFIGURED');
  });

  it.each(['', '   ', '@', ' @ '])('consulta vazia (%j) lanca USER_NOT_FOUND', async (q) => {
    await expect(sendFriendRequest('u1', q)).rejects.toThrow('USER_NOT_FOUND');
    expect(fake.client.from).not.toHaveBeenCalled();
  });

  it('busca por username (removendo @) e cria o pedido pendente', async () => {
    fake.enqueue('profiles', { data: { id: 'p2' } });
    await sendFriendRequest('u1', ' @Ana ');

    const [profCall] = fake.callsFor('profiles');
    expect(fake.opArgs(profCall, 'ilike')).toEqual(['username', 'Ana']);
    const [lookup, insert] = fake.callsFor('friendships');
    expect(fake.opArgs(lookup, 'or')).toEqual([
      'and(requester_id.eq.u1,addressee_id.eq.p2),and(requester_id.eq.p2,addressee_id.eq.u1)',
    ]);
    expect(fake.opArgs(insert, 'insert')?.[0]).toEqual({
      requester_id: 'u1',
      addressee_id: 'p2',
      status: 'pending',
    });
  });

  it('busca o apelido mesmo quando o texto parece um codigo antigo', async () => {
    fake.enqueue('profiles', { data: { id: 'p2' } });
    await sendFriendRequest('u1', 'tune-1234');
    const [profCall] = fake.callsFor('profiles');
    expect(fake.opArgs(profCall, 'ilike')).toEqual(['username', 'tune-1234']);
    expect(fake.callsFor('friendships')).toHaveLength(2);
  });

  it('usuario nao encontrado lanca USER_NOT_FOUND', async () => {
    fake.enqueue('profiles', { data: null });
    await expect(sendFriendRequest('u1', 'ninguem')).rejects.toThrow('USER_NOT_FOUND');
  });

  it('nao permite adicionar a si mesmo', async () => {
    fake.enqueue('profiles', { data: { id: 'u1' } });
    await expect(sendFriendRequest('u1', 'eu')).rejects.toThrow('USER_NOT_FOUND');
  });

  it('retorna sem inserir quando a amizade/pedido ja existe', async () => {
    fake.enqueue('profiles', { data: { id: 'p2' } });
    fake.enqueue('friendships', { data: { id: 'f1' } });
    await sendFriendRequest('u1', 'ana');
    expect(fake.callsFor('friendships')).toHaveLength(1);
  });

  it('propaga erro de insercao', async () => {
    fake.enqueue('profiles', { data: { id: 'p2' } });
    fake.enqueue('friendships', {}, { error: { message: 'falhou' } });
    await expect(sendFriendRequest('u1', 'ana')).rejects.toThrow('falhou');
  });
});

describe('respondToFriendRequest', () => {
  it('sem supabase nao faz nada', async () => {
    useNoSupabase();
    await expect(respondToFriendRequest('f1', true)).resolves.toBeUndefined();
  });

  it('aceitar atualiza o status para accepted', async () => {
    await respondToFriendRequest('f1', true);
    const [call] = fake.callsFor('friendships');
    expect(fake.opArgs(call, 'update')?.[0]).toEqual({ status: 'accepted' });
    expect(fake.opArgs(call, 'eq')).toEqual(['id', 'f1']);
    expect(fake.opArgs(call, 'delete')).toBeUndefined();
  });

  it('recusar apaga a amizade', async () => {
    await respondToFriendRequest('f1', false);
    const [call] = fake.callsFor('friendships');
    expect(call.ops.map((o) => o.method)).toEqual(['delete', 'eq']);
    expect(fake.opArgs(call, 'eq')).toEqual(['id', 'f1']);
  });
});

describe('searchProfiles', () => {
  it('sem supabase devolve lista vazia', async () => {
    useNoSupabase();
    await expect(searchProfiles('u1', 'ana')).resolves.toEqual([]);
  });

  it.each(['', 'a', ' @a ', '%_'])('texto curto ou so de curingas (%j) nao consulta o servidor', async (q) => {
    await expect(searchProfiles('u1', q)).resolves.toEqual([]);
    expect(fake.client.from).not.toHaveBeenCalled();
  });

  it('busca por nome ou usuario, exclui voce e limita a 8', async () => {
    fake.enqueue('profiles', {
      data: [
        { id: 'p2', username: 'ana', display_name: 'Ana Maria', avatar_url: '🦊' },
        { id: 'p3', username: null, display_name: null, avatar_url: null },
      ],
    });
    const hits = await searchProfiles('u1', ' @Ana ');
    const [call] = fake.callsFor('profiles');
    expect(fake.opArgs(call, 'or')).toEqual(['username.ilike.%Ana%,display_name.ilike.%Ana%']);
    expect(fake.opArgs(call, 'neq')).toEqual(['id', 'u1']);
    expect(fake.opArgs(call, 'limit')).toEqual([8]);
    expect(hits).toEqual([
      { id: 'p2', username: 'ana', displayName: 'Ana Maria', avatarUrl: '🦊' },
      { id: 'p3', username: '', displayName: 'Player', avatarUrl: '🎧' },
    ]);
  });

  it('usa o apelido como nome quando falta o nome de exibicao', async () => {
    fake.enqueue('profiles', { data: [{ id: 'p4', username: 'zed', display_name: null, avatar_url: '🎧' }] });
    const [hit] = await searchProfiles('u1', 'zed');
    expect(hit.displayName).toBe('zed');
  });

  it('remove caracteres que alterariam o filtro (virgula, parenteses, aspas) e corta em 30', async () => {
    fake.enqueue('profiles', { data: [] });
    await searchProfiles('u1', `a,b(c)*"x'%_${'z'.repeat(40)}`);
    const [call] = fake.callsFor('profiles');
    const filter = fake.opArgs(call, 'or')?.[0] as string;
    const term = filter.split(',')[0].replace('username.ilike.%', '').replace(/%$/, '');
    expect(term).toHaveLength(30);
    expect(term).not.toMatch(/[,()*"'%_]/);
  });

  it('resposta que nao e lista vira vazia', async () => {
    fake.enqueue('profiles', { data: null });
    await expect(searchProfiles('u1', 'ana')).resolves.toEqual([]);
  });
});
