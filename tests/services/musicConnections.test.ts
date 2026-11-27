import { createFakeSupabase, FakeSupabase } from '../helpers/g3-fakeSupabase';
import type { Source } from '../../src/types/game';
import type { MusicTaste, PlatformConnection } from '../../src/types/online';

const holder = vi.hoisted(() => ({ client: null as unknown }));
const musicMock = vi.hoisted(() => ({
  searchCatalog: vi.fn(),
  getGenres: vi.fn(),
}));

vi.mock('../../src/lib/supabase', () => ({
  get supabase() {
    return holder.client;
  },
  isSupabaseConfigured: true,
}));

vi.mock('../../src/services/music', () => ({
  searchCatalog: musicMock.searchCatalog,
  getGenres: musicMock.getGenres,
}));

import {
  startPlatformOAuth,
  syncPlatformByPublicLink,
  syncSpotifyWithToken,
  syncYouTubeWithToken,
} from '../../src/services/musicConnections';

let fake: FakeSupabase;

const artist = (name: string, id = name.toLowerCase()): Source => ({ id, type: 'artist', name });
const genre = (name: string, id = name.toLowerCase()): Source => ({ id, type: 'genre', name });

function emptyTaste(overrides: Partial<MusicTaste> = {}): MusicTaste {
  return {
    userId: 'u1',
    favoriteArtists: [],
    favoriteGenres: [],
    favoriteDecades: [],
    learnedAffinities: [],
    connectedPlatforms: {},
    ...overrides,
  };
}

function res(body: unknown, ok = true): Response {
  return { ok, json: async () => body } as unknown as Response;
}

type Routes = Record<string, Response | (() => Response)>;

/** fetch que roteia por prefixo de URL e falha em qualquer rota nao prevista. */
function stubFetch(routes: Routes) {
  const fn = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const key = Object.keys(routes).find((k) => url.startsWith(k));
    if (!key) throw new Error(`rota nao prevista: ${url}`);
    const r = routes[key];
    return typeof r === 'function' ? r() : r;
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

beforeEach(() => {
  fake = createFakeSupabase();
  holder.client = fake.client;
  musicMock.searchCatalog.mockReset();
  musicMock.getGenres.mockReset();
  // Por padrao o catalogo conhece qualquer nome como um artista de mesmo nome.
  musicMock.searchCatalog.mockImplementation(async (name: string) => [genre('x-' + name), artist(name)]);
  musicMock.getGenres.mockResolvedValue([]);
});

describe('startPlatformOAuth', () => {
  it('sem supabase lanca SUPABASE_NOT_CONFIGURED', async () => {
    holder.client = null;
    await expect(startPlatformOAuth('spotify')).rejects.toThrow('SUPABASE_NOT_CONFIGURED');
    expect(localStorage.getItem('tuneapp.pending_music_oauth')).toBeNull();
  });

  it('com sessao ativa vincula a identidade e nao chama signInWithOAuth', async () => {
    fake.client.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
    fake.client.auth.linkIdentity!.mockResolvedValue({ error: null });

    await startPlatformOAuth('spotify');

    expect(localStorage.getItem('tuneapp.pending_music_oauth')).toBe('spotify');
    expect(fake.client.auth.linkIdentity).toHaveBeenCalledWith({
      provider: 'spotify',
      options: {
        scopes: 'user-read-email user-top-read user-follow-read playlist-read-private',
        redirectTo: window.location.origin,
      },
    });
    expect(fake.client.auth.signInWithOAuth).not.toHaveBeenCalled();
  });

  it('YouTube usa o provider google com escopo do YouTube', async () => {
    fake.client.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
    fake.client.auth.linkIdentity!.mockResolvedValue({ error: null });

    await startPlatformOAuth('youtube');

    expect(localStorage.getItem('tuneapp.pending_music_oauth')).toBe('youtube');
    expect(fake.client.auth.linkIdentity).toHaveBeenCalledWith({
      provider: 'google',
      options: {
        scopes: 'email profile https://www.googleapis.com/auth/youtube.readonly',
        redirectTo: window.location.origin,
      },
    });
  });

  it('se linkIdentity falha, cai para signInWithOAuth', async () => {
    fake.client.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
    fake.client.auth.linkIdentity!.mockResolvedValue({ error: { message: 'ja vinculado' } });
    fake.client.auth.signInWithOAuth.mockResolvedValue({ error: null });

    await startPlatformOAuth('youtube');

    expect(fake.client.auth.signInWithOAuth).toHaveBeenCalledWith(
      expect.objectContaining({ provider: 'google' })
    );
  });

  it('sem sessao faz signInWithOAuth direto', async () => {
    fake.client.auth.getSession.mockResolvedValue({ data: { session: null } });
    fake.client.auth.signInWithOAuth.mockResolvedValue({ error: null });

    await startPlatformOAuth('spotify');

    expect(fake.client.auth.linkIdentity).not.toHaveBeenCalled();
    expect(fake.client.auth.signInWithOAuth).toHaveBeenCalledTimes(1);
  });

  it('sem suporte a linkIdentity faz signInWithOAuth', async () => {
    fake.client.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
    fake.client.auth.linkIdentity = undefined;
    fake.client.auth.signInWithOAuth.mockResolvedValue({ error: null });

    await startPlatformOAuth('spotify');

    expect(fake.client.auth.signInWithOAuth).toHaveBeenCalledTimes(1);
  });

  it('propaga o erro de signInWithOAuth', async () => {
    fake.client.auth.getSession.mockResolvedValue({ data: { session: null } });
    fake.client.auth.signInWithOAuth.mockResolvedValue({ error: { message: 'oauth negado' } });
    await expect(startPlatformOAuth('spotify')).rejects.toThrow('oauth negado');
  });
});

describe('syncSpotifyWithToken', () => {
  const topUrl = 'https://api.spotify.com/v1/me/top/artists';
  const followUrl = 'https://api.spotify.com/v1/me/following';
  const meUrl = 'https://api.spotify.com/v1/me';

  it('token expirado (top artists nao ok) lanca SPOTIFY_TOKEN_EXPIRED', async () => {
    stubFetch({ [topUrl]: res({}, false), [followUrl]: res({}), [meUrl]: res({}) });
    await expect(syncSpotifyWithToken('tok', emptyTaste())).rejects.toThrow('SPOTIFY_TOKEN_EXPIRED');
  });

  it('importa artistas, generos e nome da conta enviando o Bearer token', async () => {
    musicMock.getGenres.mockResolvedValue([genre('Rock'), genre('Jazz')]);
    const fetchFn = stubFetch({
      [topUrl]: res({ items: [{ name: 'Queen', genres: ['classic rock'] }, { name: 'ABBA' }] }),
      [followUrl]: res({ artists: { items: [{ name: 'Muse', genres: ['alternative rock'] }] } }),
      [meUrl]: res({ display_name: 'Ana' }),
    });
    const taste = emptyTaste({ favoriteArtists: [artist('Old')], favoriteGenres: [genre('Pop')] });

    const out = await syncSpotifyWithToken('tok', taste);

    expect(fetchFn).toHaveBeenCalledTimes(3);
    for (const call of fetchFn.mock.calls) {
      expect((call as unknown as [unknown, RequestInit])[1].headers).toEqual({ Authorization: 'Bearer tok' });
    }
    expect(out.favoriteArtists.map((a) => a.name)).toEqual(['Queen', 'ABBA', 'Muse', 'Old']);
    expect(out.favoriteGenres.map((g) => g.name)).toEqual(['Rock', 'Pop']);
    expect(out.connectedPlatforms.spotify).toEqual({
      platform: 'spotify',
      method: 'oauth',
      externalName: 'Ana',
      artistsImported: 3,
      syncedAt: expect.any(String),
    });
    // Preserva os demais campos do gosto original.
    expect(out.userId).toBe('u1');
  });

  it('tolera follow/me indisponiveis e respostas sem campos opcionais', async () => {
    stubFetch({ [topUrl]: res({}), [followUrl]: res({}, false), [meUrl]: res({}, false) });
    const taste = emptyTaste({ connectedPlatforms: { youtube: { platform: 'youtube' } as PlatformConnection } });

    const out = await syncSpotifyWithToken('tok', taste);

    expect(out.favoriteArtists).toEqual([]);
    expect(out.favoriteGenres).toEqual([]);
    expect(out.connectedPlatforms.spotify?.externalName).toBe('Spotify');
    expect(out.connectedPlatforms.spotify?.artistsImported).toBe(0);
    // Mantem outras plataformas ja conectadas.
    expect(out.connectedPlatforms.youtube).toBeDefined();
    expect(musicMock.getGenres).not.toHaveBeenCalled();
  });

  it('follow ok sem "artists" e me ok sem display_name usam os padroes', async () => {
    stubFetch({
      [topUrl]: res({ items: [{ name: 'Queen' }] }),
      [followUrl]: res({}),
      [meUrl]: res({}),
    });
    const out = await syncSpotifyWithToken('tok', emptyTaste());
    expect(out.favoriteArtists.map((a) => a.name)).toEqual(['Queen']);
    expect(out.connectedPlatforms.spotify?.externalName).toBe('Spotify');
  });

  it('resolucao de generos: casa nos dois sentidos, ignora nao-casados e falha silenciosa', async () => {
    musicMock.getGenres.mockResolvedValue([genre('Rock'), genre('Hip Hop'), genre('Jazz')]);
    stubFetch({
      [topUrl]: res({ items: [{ name: 'A1', genres: ['ROCK', 'hip'] }] }),
      [followUrl]: res({}),
      [meUrl]: res({}),
    });
    const out = await syncSpotifyWithToken('tok', emptyTaste());
    // "ROCK" contem "rock"; "hip" esta contido em "hip hop"; "jazz" nao casa.
    expect(out.favoriteGenres.map((g) => g.name)).toEqual(['Rock', 'Hip Hop']);
  });

  it('limita generos importados a 8', async () => {
    const many = Array.from({ length: 12 }, (_, i) => genre(`g${i}`));
    musicMock.getGenres.mockResolvedValue(many);
    stubFetch({
      [topUrl]: res({ items: [{ name: 'A1', genres: ['g'] }] }),
      [followUrl]: res({}),
      [meUrl]: res({}),
    });
    const out = await syncSpotifyWithToken('tok', emptyTaste());
    expect(out.favoriteGenres).toHaveLength(8);
  });

  it('se getGenres falha, segue sem generos', async () => {
    musicMock.getGenres.mockRejectedValue(new Error('catalogo fora'));
    stubFetch({
      [topUrl]: res({ items: [{ name: 'Queen', genres: ['rock'] }] }),
      [followUrl]: res({}),
      [meUrl]: res({}),
    });
    const out = await syncSpotifyWithToken('tok', emptyTaste());
    expect(out.favoriteGenres).toEqual([]);
    expect(out.favoriteArtists.map((a) => a.name)).toEqual(['Queen']);
  });

  it('normaliza nomes, descarta curtos/duplicados, limita a 12 e ignora buscas que falham ou nao acham artista', async () => {
    musicMock.searchCatalog.mockImplementation(async (name: string) => {
      if (name === 'Boom') throw new Error('falha');
      if (name === 'SoGenero') return [genre('x')];
      return [artist(name)];
    });
    const items = [
      { name: 'Daft Punk - Topic' },
      { name: 'DaftPunk' },
      { name: 'ArtistaVEVO' },
      { name: 'Banda (Official Video)' },
      { name: 'A' },
      { name: 'Boom' },
      { name: 'SoGenero' },
      { name: 'Daft Punk' },
      ...Array.from({ length: 10 }, (_, i) => ({ name: `Extra${i}` })),
    ];
    stubFetch({ [topUrl]: res({ items }), [followUrl]: res({}, false), [meUrl]: res({}, false) });

    const out = await syncSpotifyWithToken('tok', emptyTaste());

    const searched = musicMock.searchCatalog.mock.calls.map((c) => c[0]);
    expect(searched.slice(0, 5)).toEqual(['Daft Punk', 'DaftPunk', 'Artista', 'Banda', 'Boom']);
    expect(searched).toHaveLength(12);
    expect(searched).not.toContain('A');
    expect(musicMock.searchCatalog).toHaveBeenCalledWith('Daft Punk', false);
    // 12 buscas, 2 sem resultado (Boom lanca, SoGenero so tem genero) => 10 artistas.
    expect(out.favoriteArtists).toHaveLength(10);
    expect(out.favoriteArtists.map((a) => a.name)).not.toContain('Boom');
  });
});

describe('syncYouTubeWithToken', () => {
  const likedUrl = 'https://www.googleapis.com/youtube/v3/videos';
  const subsUrl = 'https://www.googleapis.com/youtube/v3/subscriptions';

  it('quando ambos falham lanca YOUTUBE_TOKEN_EXPIRED', async () => {
    stubFetch({ [likedUrl]: res({}, false), [subsUrl]: res({}, false) });
    await expect(syncYouTubeWithToken('tok', emptyTaste())).rejects.toThrow('YOUTUBE_TOKEN_EXPIRED');
  });

  it('extrai artistas de videos curtidos (canal + titulo "Artista - Musica") e inscricoes', async () => {
    const fetchFn = stubFetch({
      [likedUrl]: res({
        items: [
          { snippet: { channelTitle: 'Queen Official', title: 'Queen - Bohemian Rhapsody' } },
          { snippet: { title: 'Sem hifen' } },
          { snippet: {} },
          {},
        ],
      }),
      [subsUrl]: res({ items: [{ snippet: { title: 'ABBA' } }, { snippet: {} }, {}] }),
    });

    const out = await syncYouTubeWithToken('tok', emptyTaste({ favoriteArtists: [artist('Old')] }));

    for (const call of fetchFn.mock.calls) {
      expect((call as unknown as [unknown, RequestInit])[1].headers).toEqual({ Authorization: 'Bearer tok' });
    }
    expect(out.favoriteArtists.map((a) => a.name)).toEqual(['Queen Official', 'Queen', 'ABBA', 'Old']);
    expect(out.connectedPlatforms.youtube).toEqual({
      platform: 'youtube',
      method: 'oauth',
      externalName: 'YouTube Music',
      artistsImported: 3,
      syncedAt: expect.any(String),
    });
  });

  it('funciona apenas com videos curtidos (inscricoes indisponiveis)', async () => {
    stubFetch({
      [likedUrl]: res({ items: [{ snippet: { channelTitle: 'Muse' } }] }),
      [subsUrl]: res({}, false),
    });
    const out = await syncYouTubeWithToken('tok', emptyTaste());
    expect(out.favoriteArtists.map((a) => a.name)).toEqual(['Muse']);
  });

  it('funciona apenas com inscricoes (curtidos indisponiveis) e sem items', async () => {
    stubFetch({ [likedUrl]: res({}, false), [subsUrl]: res({}) });
    const out = await syncYouTubeWithToken('tok', emptyTaste());
    expect(out.favoriteArtists).toEqual([]);
    expect(out.connectedPlatforms.youtube?.artistsImported).toBe(0);
  });

  it('curtidos ok sem items tambem e aceito', async () => {
    stubFetch({ [likedUrl]: res({}), [subsUrl]: res({ items: [{ snippet: { title: 'Muse' } }] }) });
    const out = await syncYouTubeWithToken('tok', emptyTaste());
    expect(out.favoriteArtists.map((a) => a.name)).toEqual(['Muse']);
  });
});

describe('syncPlatformByPublicLink', () => {
  it('link vazio lanca EMPTY_LINK', async () => {
    await expect(syncPlatformByPublicLink('spotify', '   ', emptyTaste())).rejects.toThrow('EMPTY_LINK');
  });

  describe('Deezer (cliente direto)', () => {
    it('importa playlist: deduplica, ignora artistas invalidos e usa o titulo', async () => {
      const fetchFn = stubFetch({
        '/api/deezer/playlist/123': res({
          title: 'Meus Hits',
          tracks: {
            data: [
              { artist: { id: 1, name: 'Queen', picture_medium: 'q.jpg' } },
              { artist: { id: 1, name: 'Queen' } },
              { artist: { id: 2 } },
              { artist: { name: 'Sem id' } },
              {},
              { artist: { id: 3, name: 'ABBA' } },
            ],
          },
        }),
      });

      const out = await syncPlatformByPublicLink(
        'deezer',
        '  https://www.deezer.com/br/playlist/123  ',
        emptyTaste({ favoriteArtists: [{ id: '3', type: 'artist', name: 'ABBA' }] })
      );

      expect(fetchFn).toHaveBeenCalledWith('/api/deezer/playlist/123');
      expect(out.favoriteArtists).toEqual([
        { id: '1', type: 'artist', name: 'Queen', image: 'q.jpg' },
        { id: '3', type: 'artist', name: 'ABBA', image: undefined },
      ]);
      expect(out.connectedPlatforms.deezer).toEqual({
        platform: 'deezer',
        method: 'public_link',
        externalName: 'Meus Hits',
        externalUrl: 'https://www.deezer.com/br/playlist/123',
        artistsImported: 2,
        syncedAt: expect.any(String),
      });
    });

    it('playlist sem titulo/faixas usa o nome padrao e importa zero artistas', async () => {
      holder.client = null;
      stubFetch({ '/api/deezer/playlist/9': res({}) });
      // Diferente das outras plataformas, o fluxo Deezer nao exige artistas.
      const out = await syncPlatformByPublicLink('deezer', 'deezer.com/playlist/9', emptyTaste());
      expect(out.connectedPlatforms.deezer?.externalName).toBe('Playlist #9');
      expect(out.connectedPlatforms.deezer?.artistsImported).toBe(0);
    });

    it('limita a playlist a 14 artistas', async () => {
      stubFetch({
        '/api/deezer/playlist/5': res({
          title: 'T',
          tracks: {
            data: Array.from({ length: 20 }, (_, i) => ({ artist: { id: i + 1, name: `Art${i + 1}` } })),
          },
        }),
      });
      const out = await syncPlatformByPublicLink('deezer', 'https://deezer.com/playlist/5', emptyTaste());
      expect(out.connectedPlatforms.deezer?.artistsImported).toBe(14);
    });

    it('importa perfil por URL profile/ID', async () => {
      const fetchFn = stubFetch({
        '/api/deezer/user/77/artists': res({
          data: [{ id: 10, name: 'Muse', picture_medium: 'm.jpg' }, { id: 11, name: 'Coldplay' }],
        }),
        '/api/deezer/user/77': res({ name: 'Ana D' }),
      });
      const out = await syncPlatformByPublicLink('deezer', 'https://www.deezer.com/profile/77', emptyTaste());
      const urls = fetchFn.mock.calls.map((c) => String(c[0]));
      expect(urls).toEqual(['/api/deezer/user/77', '/api/deezer/user/77/artists?limit=16']);
      expect(out.favoriteArtists).toEqual([
        { id: '10', type: 'artist', name: 'Muse', image: 'm.jpg' },
        { id: '11', type: 'artist', name: 'Coldplay', image: undefined },
      ]);
      expect(out.connectedPlatforms.deezer?.externalName).toBe('Ana D');
    });

    it('aceita apenas o ID numerico; usa nome padrao quando user falha e sem data', async () => {
      stubFetch({
        '/api/deezer/user/42/artists': res({}),
        '/api/deezer/user/42': res({}, false),
      });
      const out = await syncPlatformByPublicLink('deezer', '42', emptyTaste());
      expect(out.connectedPlatforms.deezer?.externalName).toBe('Deezer #42');
      expect(out.favoriteArtists).toEqual([]);
    });

    it('perfil com user ok mas sem nome usa Deezer #id', async () => {
      stubFetch({
        '/api/deezer/user/43/artists': res({ data: [] }),
        '/api/deezer/user/43': res({}),
      });
      const out = await syncPlatformByPublicLink('deezer', '43', emptyTaste());
      expect(out.connectedPlatforms.deezer?.externalName).toBe('Deezer #43');
    });

    it('sem supabase, falhas do cliente direto viram INVALID_DEEZER_LINK', async () => {
      holder.client = null;
      stubFetch({
        '/api/deezer/playlist/1': res({}, false),
        '/api/deezer/user/2/artists': res({}, false),
        '/api/deezer/user/2': res({}),
      });
      await expect(syncPlatformByPublicLink('deezer', 'playlist/1', emptyTaste())).rejects.toThrow(
        'INVALID_DEEZER_LINK'
      );
      await expect(syncPlatformByPublicLink('deezer', 'profile/2', emptyTaste())).rejects.toThrow(
        'INVALID_DEEZER_LINK'
      );
      // Texto sem playlist/profile/ID tambem.
      await expect(syncPlatformByPublicLink('deezer', 'abc', emptyTaste())).rejects.toThrow(
        'INVALID_DEEZER_LINK'
      );
    });

    it('com supabase, cai para a Edge Function music-sync quando o cliente direto falha', async () => {
      stubFetch({ '/api/deezer/playlist/1': res({}, false) });
      fake.client.functions.invoke.mockResolvedValue({
        data: { externalName: 'Playlist EF', artists: ['Queen', 'ABBA'] },
        error: null,
      });

      const out = await syncPlatformByPublicLink('deezer', 'playlist/1', emptyTaste());

      expect(fake.client.functions.invoke).toHaveBeenCalledWith('music-sync', {
        body: { platform: 'deezer', url: 'playlist/1' },
      });
      expect(out.favoriteArtists.map((a) => a.name)).toEqual(['Queen', 'ABBA']);
      expect(out.connectedPlatforms.deezer?.externalName).toBe('Playlist EF');
    });

    it('Edge Function sem externalName usa "Deezer"', async () => {
      stubFetch({});
      fake.client.functions.invoke.mockResolvedValue({ data: { artists: ['Queen'] }, error: null });
      const out = await syncPlatformByPublicLink('deezer', 'playlist/1', emptyTaste());
      expect(out.connectedPlatforms.deezer?.externalName).toBe('Deezer');
    });

    it.each([
      ['erro', { data: { artists: ['x'] }, error: { message: 'x' } }],
      ['sem artists', { data: {}, error: null }],
      ['data nulo', { data: null, error: null }],
    ])('Edge Function com %s lanca INVALID_DEEZER_LINK', async (_label, response) => {
      stubFetch({});
      fake.client.functions.invoke.mockResolvedValue(response);
      await expect(syncPlatformByPublicLink('deezer', 'playlist/1', emptyTaste())).rejects.toThrow(
        'INVALID_DEEZER_LINK'
      );
    });
  });

  describe('Spotify / Tidal / YouTube via Edge Function', () => {
    it('usa os artistas da Edge Function quando retornam', async () => {
      stubFetch({});
      fake.client.functions.invoke.mockResolvedValue({
        data: { externalName: 'Playlist SP', artists: ['Queen'] },
        error: null,
      });
      const out = await syncPlatformByPublicLink(
        'spotify',
        'https://open.spotify.com/playlist/abc',
        emptyTaste()
      );
      expect(fake.client.functions.invoke).toHaveBeenCalledWith('music-sync', {
        body: { platform: 'spotify', url: 'https://open.spotify.com/playlist/abc' },
      });
      expect(out.connectedPlatforms.spotify).toEqual({
        platform: 'spotify',
        method: 'public_link',
        externalName: 'Playlist SP',
        externalUrl: 'https://open.spotify.com/playlist/abc',
        artistsImported: 1,
        syncedAt: expect.any(String),
      });
    });

    it('sem externalName na resposta usa o id da plataforma', async () => {
      stubFetch({});
      fake.client.functions.invoke.mockResolvedValue({ data: { artists: ['Queen'] }, error: null });
      const out = await syncPlatformByPublicLink('tidal', 'https://tidal.com/browse/playlist/x', emptyTaste());
      expect(out.connectedPlatforms.tidal?.externalName).toBe('tidal');
    });

    it('YouTube: fallback oEmbed com titulo "Artista - Musica"', async () => {
      fake.client.functions.invoke.mockResolvedValue({ data: null, error: { message: 'nao publicada' } });
      const fetchFn = stubFetch({
        'https://www.youtube.com/oembed': res({ title: 'Queen - Bohemian', author_name: 'QueenVEVO' }),
      });
      const out = await syncPlatformByPublicLink('youtube', 'https://youtu.be/abc', emptyTaste());
      expect(String(fetchFn.mock.calls[0][0])).toBe(
        `https://www.youtube.com/oembed?url=${encodeURIComponent('https://youtu.be/abc')}&format=json`
      );
      expect(out.favoriteArtists.map((a) => a.name)).toEqual(['Queen']);
      expect(out.connectedPlatforms.youtube?.externalName).toBe('Queen - Bohemian');
    });

    it('YouTube: fallback oEmbed sem hifen usa o autor; sem titulo usa padrao', async () => {
      holder.client = null;
      stubFetch({ 'https://www.youtube.com/oembed': res({ author_name: 'Muse' }) });
      const out = await syncPlatformByPublicLink('youtube', 'https://youtu.be/abc', emptyTaste());
      expect(out.connectedPlatforms.youtube?.externalName).toBe('YouTube Music');
      expect(out.favoriteArtists.map((a) => a.name)).toEqual(['Muse']);
    });

    it('YouTube: titulo sem hifen e sem autor nao encontra artistas', async () => {
      holder.client = null;
      stubFetch({ 'https://www.youtube.com/oembed': res({ title: 'Sem hifen' }) });
      await expect(
        syncPlatformByPublicLink('youtube', 'https://youtu.be/abc', emptyTaste())
      ).rejects.toThrow('NO_ARTISTS_FOUND_IN_LINK');
    });

    it('YouTube: oEmbed indisponivel lanca NO_ARTISTS_FOUND_IN_LINK', async () => {
      holder.client = null;
      stubFetch({ 'https://www.youtube.com/oembed': res({}, false) });
      await expect(
        syncPlatformByPublicLink('youtube', 'https://youtu.be/abc', emptyTaste())
      ).rejects.toThrow('NO_ARTISTS_FOUND_IN_LINK');
    });

    it('Spotify: fallback oEmbed usa o titulo como nome', async () => {
      holder.client = null;
      stubFetch({ 'https://open.spotify.com/oembed': res({ title: 'Queen' }) });
      const out = await syncPlatformByPublicLink('spotify', 'https://open.spotify.com/artist/1', emptyTaste());
      expect(out.connectedPlatforms.spotify?.externalName).toBe('Queen');
      expect(out.favoriteArtists.map((a) => a.name)).toEqual(['Queen']);
    });

    it('Spotify: oEmbed sem titulo usa "Spotify" e nao acha artistas', async () => {
      stubFetch({ 'https://open.spotify.com/oembed': res({}) });
      fake.client.functions.invoke.mockResolvedValue({ data: { artists: [] }, error: null });
      musicMock.searchCatalog.mockResolvedValue([]);
      await expect(
        syncPlatformByPublicLink('spotify', 'https://open.spotify.com/artist/1', emptyTaste())
      ).rejects.toThrow('NO_ARTISTS_FOUND_IN_LINK');
      // Nome vazio (< 2 caracteres) nunca chega ao catalogo.
      expect(musicMock.searchCatalog).not.toHaveBeenCalled();
    });

    it('Spotify: oEmbed indisponivel lanca NO_ARTISTS_FOUND_IN_LINK', async () => {
      holder.client = null;
      stubFetch({ 'https://open.spotify.com/oembed': res({}, false) });
      await expect(
        syncPlatformByPublicLink('spotify', 'https://open.spotify.com/artist/1', emptyTaste())
      ).rejects.toThrow('NO_ARTISTS_FOUND_IN_LINK');
    });

    it('Tidal com URL sem resultados lanca NO_ARTISTS_FOUND_IN_LINK', async () => {
      holder.client = null;
      stubFetch({});
      await expect(
        syncPlatformByPublicLink('tidal', 'https://tidal.com/browse/playlist/x', emptyTaste())
      ).rejects.toThrow('NO_ARTISTS_FOUND_IN_LINK');
    });

    it('texto livre (nao-URL) e resolvido como lista de nomes separada por virgula', async () => {
      holder.client = null;
      const out = await syncPlatformByPublicLink(
        'tidal',
        'Queen, ABBA, Muse, Coldplay, Radiohead, Blur',
        emptyTaste()
      );
      expect(out.favoriteArtists.map((a) => a.name)).toEqual([
        'Queen',
        'ABBA',
        'Muse',
        'Coldplay',
        'Radiohead',
        'Blur',
      ]);
      const conn = out.connectedPlatforms.tidal!;
      expect(conn.externalName).toBe('Queen, ABBA, Muse, Coldplay,');
      expect(conn.externalName).toHaveLength(28);
      expect(conn.method).toBe('public_link');
    });

    it('texto livre do YouTube passa primeiro pelo oEmbed e depois pela busca direta', async () => {
      holder.client = null;
      stubFetch({ 'https://www.youtube.com/oembed': res({}, false) });
      const out = await syncPlatformByPublicLink('youtube', 'Queen', emptyTaste());
      expect(out.favoriteArtists.map((a) => a.name)).toEqual(['Queen']);
    });

    it('mescla com artistas ja existentes (novos primeiro, sem duplicar) e limita a 24', async () => {
      holder.client = null;
      const existing = Array.from({ length: 24 }, (_, i) => artist(`Old${i}`));
      const out = await syncPlatformByPublicLink(
        'tidal',
        'Queen, Old3',
        emptyTaste({ favoriteArtists: existing })
      );
      expect(out.favoriteArtists).toHaveLength(24);
      expect(out.favoriteArtists.slice(0, 3).map((a) => a.name)).toEqual(['Queen', 'Old3', 'Old0']);
    });

    it('ignora fontes sem id ao mesclar', async () => {
      holder.client = null;
      musicMock.searchCatalog.mockResolvedValue([{ id: '', type: 'artist', name: 'Sem id' }]);
      const out = await syncPlatformByPublicLink('tidal', 'Qualquer', emptyTaste());
      expect(out.favoriteArtists).toEqual([]);
      expect(out.connectedPlatforms.tidal?.artistsImported).toBe(1);
    });
  });
});
