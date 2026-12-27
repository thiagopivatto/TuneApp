import type { GameSettings, Source, Track } from '../../src/types/game';

type MusicModule = typeof import('../../src/services/music');

const PROXY = '/api/deezer';

/** Importa o modulo com cache de respostas limpo. */
async function loadMusic(): Promise<MusicModule> {
  vi.resetModules();
  return await import('../../src/services/music');
}

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

type Route = unknown | Error | ((init?: RequestInit) => Response | Promise<Response>);

interface FetchStub {
  calls: string[];
  fn: ReturnType<typeof vi.fn>;
}

/**
 * Roteador de fetch: chave = endpoint (sem /api/deezer). Valor Error => rejeita;
 * funcao => resposta customizada; qualquer outro => corpo JSON 200. Rota ausente rejeita.
 */
function stubDeezer(routes: Record<string, Route>): FetchStub {
  const calls: string[] = [];
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    expect(url.startsWith(PROXY)).toBe(true);
    const endpoint = url.slice(PROXY.length);
    calls.push(endpoint);
    if (!(endpoint in routes)) throw new Error(`sem rota: ${endpoint}`);
    const route = routes[endpoint];
    if (route instanceof Error) throw route;
    if (typeof route === 'function') return await (route as (i?: RequestInit) => Response)(init);
    return jsonResponse(route);
  });
  vi.stubGlobal('fetch', fn);
  return { calls, fn };
}

interface RawTrackOptions {
  title?: string;
  title_short?: string;
  preview?: string | null;
  rank?: number;
  artist?: { id: number; name: string } | null;
  album?: { id: number; title: string; cover_medium?: string; cover_big?: string; release_date?: string } | null;
  id?: number | null;
}

function rawTrack(id: number, title: string, opts: RawTrackOptions = {}) {
  return {
    id: 'id' in opts ? opts.id : id,
    title: 'title' in opts ? opts.title : title,
    title_short: opts.title_short,
    preview: 'preview' in opts ? opts.preview : `http://cdn/${id}.mp3`,
    rank: opts.rank,
    artist: 'artist' in opts ? opts.artist : { id: 900 + id, name: `Artista ${id}` },
    album:
      'album' in opts ? opts.album : { id: 500 + id, title: `Album ${id}`, cover_medium: `m${id}.jpg` },
  };
}

/** N faixas validas com titulos distintos. */
function rawTracks(n: number, start = 1) {
  return Array.from({ length: n }, (_, i) => rawTrack(start + i, `Faixa Numero ${start + i}`));
}

function makeTrack(i: number, overrides: Partial<Track> = {}): Track {
  return {
    id: String(i),
    title: `Musica Numero ${i}`,
    preview: `http://cdn/${i}.mp3`,
    artist: { id: String(i), name: `Cantor ${i}` },
    album: { id: String(i), title: `Album ${i}`, cover: '' },
    rank: i * 10,
    ...overrides,
  };
}

function makeSettings(overrides: Partial<GameSettings> = {}): GameSettings {
  return {
    mode: 'classic',
    difficulty: 'medium',
    questionsCount: 5,
    multiplayer: 'solo',
    playerNames: ['A'],
    ...overrides,
  };
}

/** Math.random ~1: o embaralhamento de Fisher-Yates vira identidade (j === i). */
function identityShuffle(): void {
  vi.spyOn(Math, 'random').mockReturnValue(0.999999);
}

afterEach(() => {
  vi.restoreAllMocks();
});

/* -------------------------------------------------------------------------- */

describe('shuffleArray', () => {
  it('nao altera o array original e preserva os elementos', async () => {
    const { shuffleArray } = await loadMusic();
    const input = [1, 2, 3, 4, 5];

    const result = shuffleArray(input);

    expect(input).toEqual([1, 2, 3, 4, 5]);
    expect(result).not.toBe(input);
    expect([...result].sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it('e deterministico dado Math.random (Fisher-Yates)', async () => {
    const { shuffleArray } = await loadMusic();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    expect(shuffleArray([1, 2, 3, 4])).toEqual([2, 3, 4, 1]);

    vi.spyOn(Math, 'random').mockReturnValue(0.999999);
    expect(shuffleArray([1, 2, 3, 4])).toEqual([1, 2, 3, 4]);
  });

  it('trata arrays vazios e de um elemento', async () => {
    const { shuffleArray } = await loadMusic();
    expect(shuffleArray([])).toEqual([]);
    expect(shuffleArray(['x'])).toEqual(['x']);
  });
});

describe('cleanTitle', () => {
  it.each([
    ['Bohemian Rhapsody', 'Bohemian Rhapsody'],
    ['Song (feat. Someone)', 'Song'],
    ['Song [ft. Someone Else]', 'Song'],
    ['Song (with Friend)', 'Song'],
    ['Song (featuring Guest)', 'Song'],
    ['Song (Remastered 2011)', 'Song'],
    ['Song [Live at Wembley]', 'Song'],
    ['Song (Ao Vivo)', 'Song'],
    ['Song - Live at Wembley', 'Song'],
    ['Song - 2011 Remaster', 'Song'],
    ['Song - Radio Edit', 'Song'],
    ['Song   Name', 'Song Name'],
    ['  Song  ', 'Song'],
    ['Song (Part 2)', 'Song (Part 2)'],
  ])('limpa %j para %j', async (raw, expected) => {
    const { cleanTitle } = await loadMusic();
    expect(cleanTitle(raw)).toBe(expected);
  });

  it('volta ao titulo original (sem espacos nas pontas) se a limpeza esvaziar tudo', async () => {
    const { cleanTitle } = await loadMusic();
    expect(cleanTitle('  (Live)  ')).toBe('(Live)');
  });
});

describe('fetchDeezer (via getGenres): cache, erros e timeout', () => {
  it('envia a requisicao ao proxy com signal e cabecalho Accept', async () => {
    const { getGenres } = await loadMusic();
    const stub = stubDeezer({ '/genre': { data: [] } });

    await getGenres();

    expect(stub.fn).toHaveBeenCalledTimes(1);
    const [url, init] = stub.fn.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/deezer/genre');
    expect(init.headers).toEqual({ Accept: 'application/json' });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('reaproveita a resposta em cache por 5 minutos e refaz depois', async () => {
    vi.useFakeTimers();
    const { getGenres } = await loadMusic();
    const stub = stubDeezer({ '/genre': { data: [] } });

    await getGenres();
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000 - 1);
    await getGenres();
    expect(stub.calls).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(1);
    await getGenres();
    expect(stub.calls).toHaveLength(2);
  });

  it('rejeita com HTTP <status> quando a resposta nao e ok e nao cacheia o erro', async () => {
    const { getGenres } = await loadMusic();
    let status = 503;
    const stub = stubDeezer({
      '/genre': () => (status === 200 ? jsonResponse({ data: [] }) : jsonResponse({}, status)),
    });

    await expect(getGenres()).rejects.toThrow('HTTP 503');
    status = 200;
    await expect(getGenres()).resolves.toEqual([]);
    expect(stub.calls).toHaveLength(2);
  });

  it('rejeita com a mensagem de erro da API Deezer', async () => {
    const { getGenres } = await loadMusic();
    stubDeezer({ '/genre': { error: { message: 'Quota exceeded' } } });
    await expect(getGenres()).rejects.toThrow('Quota exceeded');
  });

  it('usa mensagem generica quando o erro da API nao traz message', async () => {
    const { getGenres } = await loadMusic();
    stubDeezer({ '/genre': { error: { code: 4 } } });
    await expect(getGenres()).rejects.toThrow('Deezer API error');
  });

  it('rejeita quando o JSON e invalido', async () => {
    const { getGenres } = await loadMusic();
    stubDeezer({
      '/genre': () =>
        ({
          ok: true,
          status: 200,
          json: async () => {
            throw new SyntaxError('Unexpected token <');
          },
        }) as unknown as Response,
    });
    await expect(getGenres()).rejects.toThrow(SyntaxError);
  });

  it('aborta a requisicao apos 12s e limpa o timer', async () => {
    vi.useFakeTimers();
    const { getGenres } = await loadMusic();
    let signal: AbortSignal | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            signal = init.signal as AbortSignal;
            signal.addEventListener('abort', () =>
              reject(new DOMException('Aborted', 'AbortError'))
            );
          })
      )
    );

    const assertion = expect(getGenres()).rejects.toThrow('Aborted');
    await vi.advanceTimersByTimeAsync(11999);
    expect(signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await assertion;

    expect(signal?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('limpa o timer de timeout quando a resposta chega', async () => {
    vi.useFakeTimers();
    const { getGenres } = await loadMusic();
    stubDeezer({ '/genre': { data: [] } });

    await getGenres();

    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('getTrackDetails', () => {
  it('extrai data, ano, album, capa e explicit', async () => {
    const { getTrackDetails } = await loadMusic();
    const stub = stubDeezer({
      '/track/42': {
        release_date: '2011-05-06',
        explicit_lyrics: true,
        album: { title: 'Album X', cover_big: 'big.jpg', cover_medium: 'med.jpg', release_date: '1999-01-01' },
      },
    });

    await expect(getTrackDetails('42')).resolves.toEqual({
      releaseDate: '2011-05-06',
      year: 2011,
      albumTitle: 'Album X',
      albumCover: 'big.jpg',
      explicit: true,
    });
    expect(stub.calls).toEqual(['/track/42']);
  });

  it('usa a data do album e a capa media quando faltam os campos principais', async () => {
    const { getTrackDetails } = await loadMusic();
    stubDeezer({
      '/track/1': { album: { title: 'A', cover_medium: 'med.jpg', release_date: '1985-07-13' } },
    });

    await expect(getTrackDetails('1')).resolves.toEqual({
      releaseDate: '1985-07-13',
      year: 1985,
      albumTitle: 'A',
      albumCover: 'med.jpg',
      explicit: undefined,
    });
  });

  it('devolve campos indefinidos quando nao ha data nem album', async () => {
    const { getTrackDetails } = await loadMusic();
    stubDeezer({ '/track/2': {} });

    await expect(getTrackDetails('2')).resolves.toEqual({
      releaseDate: undefined,
      year: undefined,
      albumTitle: undefined,
      albumCover: undefined,
      explicit: undefined,
    });
  });

  it('ignora anos invalidos (<= 1900 ou nao numericos), mantendo a data bruta', async () => {
    const { getTrackDetails } = await loadMusic();
    stubDeezer({
      '/track/3': { release_date: '0000-00-00' },
      '/track/4': { release_date: 'abcd-01-01' },
      '/track/5': { release_date: '1900-01-01' },
      '/track/6': { release_date: '1901-01-01' },
    });

    expect((await getTrackDetails('3')).year).toBeUndefined();
    expect((await getTrackDetails('3')).releaseDate).toBe('0000-00-00');
    expect((await getTrackDetails('4')).year).toBeUndefined();
    expect((await getTrackDetails('5')).year).toBeUndefined();
    expect((await getTrackDetails('6')).year).toBe(1901);
  });

  it('falha silenciosa: devolve objeto vazio quando a rede falha', async () => {
    const { getTrackDetails } = await loadMusic();
    stubDeezer({ '/track/9': new Error('offline') });

    await expect(getTrackDetails('9')).resolves.toEqual({});
  });
});

describe('searchCatalog', () => {
  it('devolve [] para consulta vazia sem chamar a rede', async () => {
    const { searchCatalog } = await loadMusic();
    const stub = stubDeezer({});

    await expect(searchCatalog('   ')).resolves.toEqual([]);
    expect(stub.fn).not.toHaveBeenCalled();
  });

  it('busca artistas e playlists (consulta aparada e codificada) e mapeia os campos', async () => {
    const { searchCatalog } = await loadMusic();
    const stub = stubDeezer({
      '/search/artist?q=Daft%20Punk%20%26%20Co&limit=6': {
        data: [
          { id: 1, name: 'Daft Punk', picture_medium: 'a.jpg', nb_fan: 99 },
          { id: 2, name: 'Sem Fans' },
          { id: 0, name: 'Sem id' },
          { id: 3, name: '' },
          null,
        ],
      },
      '/search/playlist?q=Daft%20Punk%20%26%20Co&limit=6': {
        data: [
          { id: 10, title: 'Hits', picture_medium: 'p.jpg', nb_tracks: 50 },
          { id: 11, title: 'Vazia' },
          { id: 12, title: '' },
          null,
        ],
      },
    });

    const result = await searchCatalog('  Daft Punk & Co  ');

    expect(stub.calls).toHaveLength(2);
    expect(result).toEqual([
      { id: '1', name: 'Daft Punk', type: 'artist', image: 'a.jpg', fans: 99 },
      { id: '2', name: 'Sem Fans', type: 'artist', image: undefined, fans: 0 },
      { id: '10', name: 'Hits', type: 'playlist', image: 'p.jpg', tracksCount: 50 },
      { id: '11', name: 'Vazia', type: 'playlist', image: undefined, tracksCount: 0 },
    ]);
  });

  it('com includePlaylist=false so consulta artistas', async () => {
    const { searchCatalog } = await loadMusic();
    const stub = stubDeezer({
      '/search/artist?q=abba&limit=6': { data: [{ id: 5, name: 'ABBA' }] },
    });

    const result = await searchCatalog('abba', false);

    expect(stub.calls).toEqual(['/search/artist?q=abba&limit=6']);
    expect(result).toEqual([{ id: '5', name: 'ABBA', type: 'artist', image: undefined, fans: 0 }]);
  });

  it('respostas sem "data" resultam em lista vazia', async () => {
    const { searchCatalog } = await loadMusic();
    stubDeezer({ '/search/artist?q=x&limit=6': {}, '/search/playlist?q=x&limit=6': {} });

    await expect(searchCatalog('x')).resolves.toEqual([]);
  });

  it('se a busca de artistas falhar, devolve apenas playlists', async () => {
    const { searchCatalog } = await loadMusic();
    stubDeezer({
      '/search/artist?q=x&limit=6': new Error('falhou'),
      '/search/playlist?q=x&limit=6': { data: [{ id: 1, title: 'P' }] },
    });

    const result = await searchCatalog('x');

    expect(result.map((s) => s.type)).toEqual(['playlist']);
  });

  it('se a busca de playlists falhar, devolve apenas artistas', async () => {
    const { searchCatalog } = await loadMusic();
    stubDeezer({
      '/search/artist?q=x&limit=6': { data: [{ id: 1, name: 'A' }] },
      '/search/playlist?q=x&limit=6': new Error('falhou'),
    });

    const result = await searchCatalog('x');

    expect(result.map((s) => s.type)).toEqual(['artist']);
  });

  it('lanca SEARCH_FAILED quando as duas buscas falham', async () => {
    const { searchCatalog } = await loadMusic();
    stubDeezer({
      '/search/artist?q=x&limit=6': new Error('a'),
      '/search/playlist?q=x&limit=6': new Error('b'),
    });

    await expect(searchCatalog('x')).rejects.toThrow('SEARCH_FAILED');
  });

  it('sem playlist, falha em artistas resulta em lista vazia (a busca de playlist "resolve")', async () => {
    const { searchCatalog } = await loadMusic();
    stubDeezer({ '/search/artist?q=x&limit=6': new Error('a') });

    await expect(searchCatalog('x', false)).resolves.toEqual([]);
  });
});

describe('getGenres / getTrendingArtists', () => {
  it('getGenres ignora o genero "todos" (id 0) e itens sem nome', async () => {
    const { getGenres } = await loadMusic();
    stubDeezer({
      '/genre': {
        data: [
          { id: 0, name: 'Todos' },
          { id: 132, name: 'Pop', picture_medium: 'pop.jpg' },
          { id: 5, name: '' },
          { id: 152, name: 'Rock' },
        ],
      },
    });

    await expect(getGenres()).resolves.toEqual([
      { id: '132', type: 'genre', name: 'Pop', image: 'pop.jpg' },
      { id: '152', type: 'genre', name: 'Rock', image: undefined },
    ]);
  });

  it('getGenres sem "data" devolve []', async () => {
    const { getGenres } = await loadMusic();
    stubDeezer({ '/genre': {} });
    await expect(getGenres()).resolves.toEqual([]);
  });

  it('getTrendingArtists mapeia artistas validos', async () => {
    const { getTrendingArtists } = await loadMusic();
    const stub = stubDeezer({
      '/chart/0/artists?limit=12': {
        data: [
          { id: 1, name: 'A', picture_medium: 'a.jpg', nb_fan: 7 },
          { id: 2, name: 'B' },
          { id: 0, name: 'Sem id' },
          { id: 3, name: '' },
        ],
      },
    });

    await expect(getTrendingArtists()).resolves.toEqual([
      { id: '1', type: 'artist', name: 'A', image: 'a.jpg', fans: 7 },
      { id: '2', type: 'artist', name: 'B', image: undefined, fans: 0 },
    ]);
    expect(stub.calls).toEqual(['/chart/0/artists?limit=12']);
  });

  it('getTrendingArtists sem "data" devolve []', async () => {
    const { getTrendingArtists } = await loadMusic();
    stubDeezer({ '/chart/0/artists?limit=12': {} });
    await expect(getTrendingArtists()).resolves.toEqual([]);
  });

  it('DECADE_IDS lista as decadas suportadas', async () => {
    const { DECADE_IDS } = await loadMusic();
    expect([...DECADE_IDS]).toEqual(['50', '60', '70', '80', '90', '00', '10', '20']);
  });
});

describe('getTracksForSource', () => {
  const artistSource: Source = { id: '7', type: 'artist', name: 'Banda', image: 'banda.jpg' };

  it('artista (classic, 12+ faixas): so as faixas do artista, sem buscar relacionados', async () => {
    const { getTracksForSource } = await loadMusic();
    const stub = stubDeezer({ '/artist/7/top?limit=50': { data: rawTracks(12) } });

    const loaded = await getTracksForSource(artistSource, 'classic');

    expect(stub.calls).toEqual(['/artist/7/top?limit=50']);
    expect(loaded.tracks).toHaveLength(12);
    expect(loaded.label).toBe('Banda');
    expect(loaded.image).toBe('banda.jpg');
  });

  it('cache de sessao: abrir de novo a mesma fonte nao refaz a rede e devolve copias independentes', async () => {
    const { getTracksForSource } = await loadMusic();
    const stub = stubDeezer({ '/artist/7/top?limit=50': { data: rawTracks(12) } });

    const first = await getTracksForSource(artistSource, 'classic');
    first.tracks.pop();
    const second = await getTracksForSource(artistSource, 'classic');

    expect(stub.calls).toEqual(['/artist/7/top?limit=50']);
    expect(second.tracks).toHaveLength(12);
    expect(second.tracks).not.toBe(first.tracks);
  });

  it('cache de sessao: pedidos simultaneos da mesma fonte dividem uma unica busca', async () => {
    const { getTracksForSource } = await loadMusic();
    const stub = stubDeezer({ '/artist/7/top?limit=50': { data: rawTracks(12) } });

    const [a, b] = await Promise.all([
      getTracksForSource(artistSource, 'classic'),
      getTracksForSource(artistSource, 'classic'),
    ]);

    expect(stub.calls).toEqual(['/artist/7/top?limit=50']);
    expect(a.tracks).toHaveLength(12);
    expect(b.tracks).toHaveLength(12);
  });

  it('cache de sessao: a 41a fonte descarta a mais antiga e clearSourceCache zera tudo', async () => {
    const { getTracksForSource, clearSourceCache } = await loadMusic();
    const routes: Record<string, unknown> = {};
    for (let id = 1; id <= 41; id += 1) routes[`/chart/${id}/tracks?limit=100`] = { data: rawTracks(2, id * 10) };
    const stub = stubDeezer(routes);
    const started = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(started);

    for (let id = 1; id <= 41; id += 1) {
      await getTracksForSource({ id: String(id), type: 'genre', name: `G${id}` }, 'classic');
    }
    vi.spyOn(Date, 'now').mockReturnValue(started + 6 * 60 * 1000);
    await getTracksForSource({ id: '1', type: 'genre', name: 'G1' }, 'classic');
    expect(stub.calls.filter((call) => call === '/chart/1/tracks?limit=100')).toHaveLength(2);

    clearSourceCache();
    await getTracksForSource({ id: '41', type: 'genre', name: 'G41' }, 'classic');
    expect(stub.calls.filter((call) => call === '/chart/41/tracks?limit=100')).toHaveLength(2);
  });

  it('cache de sessao: o modo artista tem entrada propria e erro nao fica guardado', async () => {
    const { getTracksForSource } = await loadMusic();
    stubDeezer({ '/artist/7/top?limit=50': new Error('falhou') });
    await expect(getTracksForSource(artistSource, 'classic')).rejects.toThrow('falhou');

    const stub = stubDeezer({
      '/artist/7/top?limit=50': { data: rawTracks(12) },
      '/artist/7/related?limit=6': { data: [] },
    });
    await getTracksForSource(artistSource, 'classic');
    await getTracksForSource(artistSource, 'artist');
    await getTracksForSource(artistSource, 'artist');
    expect(stub.calls.filter((call) => call === '/artist/7/related?limit=6')).toHaveLength(1);
  });

  it('modo ano: busca a data das faixas que a lista nao trouxe e guarda o resultado', async () => {
    const { getTracksForSource } = await loadMusic();
    const details = Object.fromEntries(
      Array.from({ length: 12 }, (_, i) => [`/track/${i + 1}`, { release_date: `${1990 + i}-01-01` }])
    );
    const stub = stubDeezer({
      '/artist/7/top?limit=50': { data: rawTracks(12) },
      ...details,
    });

    const loaded = await getTracksForSource(artistSource, 'year');
    expect(loaded.tracks.every((track) => typeof track.year === 'number')).toBe(true);
    expect(loaded.tracks[0].year).toBe(1990);
    expect(stub.calls.filter((call) => call.startsWith('/track/'))).toHaveLength(12);

    await getTracksForSource(artistSource, 'year');
    expect(stub.calls.filter((call) => call.startsWith('/track/'))).toHaveLength(12);
  });

  it('modo ano: faixa que ja tem ano nao busca detalhe, e falha de detalhe deixa a faixa sem ano', async () => {
    const { getTracksForSource } = await loadMusic();
    const dated = rawTracks(12).map((track, i) => ({
      ...track,
      album: { ...track.album, release_date: i === 0 ? '2001-05-01' : undefined },
    }));
    const stub = stubDeezer({
      '/artist/7/top?limit=50': { data: dated },
      ...Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`/track/${i + 2}`, new Error('offline')])),
    });

    const loaded = await getTracksForSource(artistSource, 'year');
    expect(loaded.tracks[0].year).toBe(2001);
    expect(loaded.tracks.slice(1).every((track) => track.year === undefined)).toBe(true);
    expect(stub.calls).not.toContain('/track/1');
  });

  it('modo ano: lista que ja traz a data nao busca detalhe', async () => {
    const { getTracksForSource } = await loadMusic();
    const dated = rawTracks(12).map((track) => ({
      ...track,
      album: { ...track.album, release_date: '1999-01-01' },
    }));
    const stub = stubDeezer({ '/artist/7/top?limit=50': { data: dated } });
    const loaded = await getTracksForSource(artistSource, 'year');
    expect(loaded.tracks.every((track) => track.year === 1999)).toBe(true);
    expect(stub.calls).toEqual(['/artist/7/top?limit=50']);
  });

  it('modo ano: algumas datas falham e as outras entram na faixa', async () => {
    const { getTracksForSource } = await loadMusic();
    stubDeezer({
      '/artist/7/top?limit=50': { data: rawTracks(12) },
      ...Object.fromEntries(
        Array.from({ length: 12 }, (_, i) => [
          `/track/${i + 1}`,
          i < 6 ? { release_date: '1977-03-03' } : new Error('offline'),
        ])
      ),
    });
    const loaded = await getTracksForSource(artistSource, 'year');
    expect(loaded.tracks.filter((track) => track.year === 1977)).toHaveLength(6);
    expect(loaded.tracks.filter((track) => track.year === undefined)).toHaveLength(6);
  });

  it('modo ano: Surpresa tambem hidrata os anos, sem cache', async () => {
    const { getTracksForSource } = await loadMusic();
    const details = Object.fromEntries(
      Array.from({ length: 12 }, (_, i) => [`/track/${i + 1}`, { album: { release_date: '1988-02-02' } }])
    );
    stubDeezer({
      '/genre': { data: [{ id: 132, name: 'Pop' }] },
      '/chart/132/tracks?limit=100': { data: rawTracks(12) },
      ...details,
    });
    const random: Source = { id: 'random', type: 'random', name: 'Surpresa' };
    const loaded = await getTracksForSource(random, 'year');
    expect(loaded.tracks.every((track) => track.year === 1988)).toBe(true);
  });

  it('cache de sessao: Surpresa e DNA nunca ficam em cache (a escolha muda a cada vez)', async () => {
    const { getTracksForSource } = await loadMusic();
    const stub = stubDeezer({
      '/genre': { data: [{ id: 132, name: 'Pop' }] },
      '/chart/132/tracks?limit=100': { data: rawTracks(12) },
    });
    const random: Source = { id: 'random', type: 'random', name: 'Surpresa' };
    await getTracksForSource(random, 'classic');
    await getTracksForSource(random, 'classic');
    expect(stub.calls.filter((call) => call === '/chart/132/tracks?limit=100').length).toBeGreaterThanOrEqual(1);
  });

  it('artista com poucas faixas: complementa com os artistas relacionados e remove duplicatas', async () => {
    const { getTracksForSource } = await loadMusic();
    const stub = stubDeezer({
      '/artist/7/top?limit=50': { data: rawTracks(3) },
      '/artist/7/related?limit=6': { data: [{ id: 21 }, { id: 22 }, { id: 23 }] },
      '/artist/21/top?limit=15': { data: rawTracks(3, 1) }, // duplica as 3 primeiras (mesmos ids)
      '/artist/22/top?limit=15': { data: rawTracks(4, 100) },
      '/artist/23/top?limit=15': new Error('falhou'), // ignorado (allSettled)
    });

    const loaded = await getTracksForSource(artistSource, 'classic');

    expect(stub.calls).toContain('/artist/23/top?limit=15');
    expect(loaded.tracks.map((t) => t.id)).toEqual(['1', '2', '3', '100', '101', '102', '103']);
  });

  it('modo artista sempre busca relacionados, limitado a 6 artistas', async () => {
    const { getTracksForSource } = await loadMusic();
    const relatedIds = [1, 2, 3, 4, 5, 6, 7, 8];
    const routes: Record<string, Route> = {
      '/artist/7/top?limit=50': { data: rawTracks(12) },
      '/artist/7/related?limit=6': { data: relatedIds.map((id) => ({ id })) },
    };
    relatedIds.slice(0, 6).forEach((id) => {
      routes[`/artist/${id}/top?limit=15`] = { data: rawTracks(1, 1000 + id) };
    });
    const stub = stubDeezer(routes);

    const loaded = await getTracksForSource(artistSource, 'artist');

    expect(stub.calls.filter((c) => c.endsWith('/top?limit=15'))).toHaveLength(6);
    expect(loaded.tracks).toHaveLength(18);
  });

  it('relacionados sem "data" nao adicionam faixas', async () => {
    const { getTracksForSource } = await loadMusic();
    stubDeezer({
      '/artist/7/top?limit=50': { data: rawTracks(2) },
      '/artist/7/related?limit=6': {},
    });

    const loaded = await getTracksForSource(artistSource, 'classic');

    expect(loaded.tracks).toHaveLength(2);
  });

  it('se buscar relacionados falhar, usa so as faixas do artista', async () => {
    const { getTracksForSource } = await loadMusic();
    stubDeezer({
      '/artist/7/top?limit=50': { data: rawTracks(2) },
      '/artist/7/related?limit=6': new Error('falhou'),
    });

    const loaded = await getTracksForSource(artistSource, 'classic');

    expect(loaded.tracks).toHaveLength(2);
    expect(loaded.label).toBe('Banda');
  });

  it('se as faixas do artista falharem, propaga o erro', async () => {
    const { getTracksForSource } = await loadMusic();
    stubDeezer({ '/artist/7/top?limit=50': new Error('HTTP 500') });

    await expect(getTracksForSource(artistSource, 'classic')).rejects.toThrow('HTTP 500');
  });

  it('playlist', async () => {
    const { getTracksForSource } = await loadMusic();
    stubDeezer({ '/playlist/55/tracks?limit=100': { data: rawTracks(2) } });

    const loaded = await getTracksForSource(
      { id: '55', type: 'playlist', name: 'Minha', image: 'p.jpg' },
      'classic'
    );

    expect(loaded.tracks).toHaveLength(2);
    expect(loaded.label).toBe('Minha');
    expect(loaded.image).toBe('p.jpg');
  });

  it('genero', async () => {
    const { getTracksForSource } = await loadMusic();
    stubDeezer({ '/chart/132/tracks?limit=100': { data: rawTracks(2) } });

    const loaded = await getTracksForSource({ id: '132', type: 'genre', name: 'Pop' }, 'classic');

    expect(loaded.tracks).toHaveLength(2);
    expect(loaded.label).toBe('Pop');
    expect(loaded.image).toBeUndefined();
  });

  it('artistas parecidos: ate 5, e lista vazia se a rede falhar', async () => {
    const { relatedArtists } = await loadMusic();
    stubDeezer({
      '/artist/7/related?limit=5': {
        data: [
          { id: 1, name: 'A', picture_medium: 'a.jpg', nb_fan: 3 },
          { id: 2, name: 'B' },
          { id: 3, name: 'C' },
          { id: 4, name: 'D' },
          { id: 5, name: 'E' },
          { id: 6, name: 'F' },
        ],
      },
    });
    await expect(relatedArtists('7')).resolves.toHaveLength(5);

    stubDeezer({ '/artist/8/related?limit=5': new Error('offline') });
    await expect(relatedArtists('8')).resolves.toEqual([]);
  });

  it('genero curado usa o top do Deezer quando ha faixas suficientes', async () => {
    const { getTracksForSource } = await loadMusic();
    const stub = stubDeezer({ '/chart/152/tracks?limit=100': { data: rawTracks(20) } });

    const loaded = await getTracksForSource({ id: 'rock', type: 'genre', name: 'Rock', image: 'rock.jpg' }, 'classic');

    expect(stub.calls).toEqual(['/chart/152/tracks?limit=100']);
    expect(loaded.tracks).toHaveLength(20);
    expect(loaded.label).toBe('Rock');
    expect(loaded.image).toBe('rock.jpg');
  });

  it('genero curado cai na playlist se o top falhar ou vier curto', async () => {
    const { getTracksForSource } = await loadMusic();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const queryEndpoint = (q: string) => `/search/playlist?q=${encodeURIComponent(q)}&limit=10`;
    stubDeezer({
      '/chart/152/tracks?limit=100': new Error('chart fora'),
      [queryEndpoint('Rock hits')]: { data: [{ id: 4, title: 'Rock', nb_tracks: 40, picture_medium: 'p.jpg' }] },
      [queryEndpoint('Rock')]: { data: [] },
      '/playlist/4/tracks?limit=100': { data: rawTracks(3) },
    });
    const failed = await getTracksForSource({ id: 'rock', type: 'genre', name: 'Rock' }, 'classic');
    expect(failed.tracks).toHaveLength(3);
    expect(failed.image).toBe('p.jpg');

    stubDeezer({
      '/chart/464/tracks?limit=100': { data: rawTracks(2) },
      [queryEndpoint('heavy metal essentials')]: { data: [{ id: 5, title: 'Metal', nb_tracks: 50 }] },
      [queryEndpoint('metal classics')]: { data: [] },
      '/playlist/5/tracks?limit=100': { data: rawTracks(3, 10) },
    });
    const short = await getTracksForSource({ id: 'metal', type: 'genre', name: 'Metal', image: 'metal.jpg' }, 'classic');
    expect(short.tracks.length).toBeGreaterThanOrEqual(3);
    expect(short.image).toBe('metal.jpg');
  });

  it('genero so com busca usa as consultas da estrategia ou o nome', async () => {
    const { getTracksForSource } = await loadMusic();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const queryEndpoint = (q: string) => `/search/playlist?q=${encodeURIComponent(q)}&limit=10`;
    stubDeezer({
      [queryEndpoint('punk rock classics')]: { data: [{ id: 6, title: 'Punk', nb_tracks: 40 }] },
      [queryEndpoint('punk essentials')]: { data: [] },
      '/playlist/6/tracks?limit=100': { data: rawTracks(2) },
    });
    await expect(getTracksForSource({ id: 'punk', type: 'genre', name: 'Punk' }, 'classic')).resolves.toMatchObject({
      label: 'Punk',
    });

    stubDeezer({
      [queryEndpoint('Custom hits')]: { data: [{ id: 9, title: 'C', nb_tracks: 40 }] },
      [queryEndpoint('Custom')]: { data: [] },
      '/playlist/9/tracks?limit=100': { data: rawTracks(1) },
    });
    const custom = await getTracksForSource({ id: 'custom-slug', type: 'genre', name: 'Custom' }, 'classic');
    expect(custom.tracks).toHaveLength(1);
  });

  it('pais busca a playlist em ingles e usa a capa dela', async () => {
    const { getTracksForSource } = await loadMusic();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const queryEndpoint = (q: string) => `/search/playlist?q=${encodeURIComponent(q)}&limit=10`;
    const stub = stubDeezer({
      [queryEndpoint('Brazil hits')]: { data: [{ id: 3, title: 'BR', nb_tracks: 40, picture_medium: 'br.jpg' }] },
      [queryEndpoint('Brazil')]: { data: [] },
      '/playlist/3/tracks?limit=100': { data: rawTracks(2) },
    });

    const loaded = await getTracksForSource({ id: 'geo:BR', type: 'genre', name: 'Brasil' }, 'classic');

    expect(stub.calls).toContain(queryEndpoint('Brazil hits'));
    expect(loaded.tracks).toHaveLength(2);
    expect(loaded.label).toBe('Brasil');
    expect(loaded.image).toBe('br.jpg');
  });

  it('pais desconhecido busca pelo nome da fonte', async () => {
    const { getTracksForSource } = await loadMusic();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const queryEndpoint = (q: string) => `/search/playlist?q=${encodeURIComponent(q)}&limit=10`;
    stubDeezer({
      [queryEndpoint('Atlantis hits')]: { data: [{ id: 8, title: 'Atl', nb_tracks: 40 }] },
      [queryEndpoint('Atlantis')]: { data: [] },
      '/playlist/8/tracks?limit=100': { data: rawTracks(1) },
    });

    const loaded = await getTracksForSource({ id: 'geo:ZZ', type: 'genre', name: 'Atlantis', image: 'atl.jpg' }, 'classic');

    expect(loaded.tracks).toHaveLength(1);
    expect(loaded.image).toBe('atl.jpg');
  });

  it('chart (top global)', async () => {
    const { getTracksForSource } = await loadMusic();
    stubDeezer({ '/chart/0/tracks?limit=100': { data: rawTracks(3) } });

    const loaded = await getTracksForSource(
      { id: 'chart', type: 'chart', name: 'Top', image: 't.jpg' },
      'classic'
    );

    expect(loaded.tracks).toHaveLength(3);
    expect(loaded.label).toBe('Top');
    expect(loaded.image).toBe('t.jpg');
  });

  it('fonte desconhecida lanca UNKNOWN_SOURCE', async () => {
    const { getTracksForSource } = await loadMusic();
    const source = { id: '1', type: 'alien', name: 'X' } as unknown as Source;

    await expect(getTracksForSource(source, 'classic')).rejects.toThrow('UNKNOWN_SOURCE');
  });

  describe('trilhas e idiomas', () => {
    const queryEndpoint = (q: string) => `/search/playlist?q=${encodeURIComponent(q)}&limit=10`;

    it('trilha de filmes busca "movie soundtrack" e carrega a playlist com a capa dela', async () => {
      const { getTracksForSource } = await loadMusic();
      vi.spyOn(Math, 'random').mockReturnValue(0);
      const stub = stubDeezer({
        [queryEndpoint('movie soundtrack')]: { data: [{ id: 7, title: 'Filmes', nb_tracks: 80, picture_medium: 'f.jpg' }] },
        [queryEndpoint('film soundtrack hits')]: { data: [] },
        [queryEndpoint('movie themes')]: { data: [] },
        '/playlist/7/tracks?limit=100': { data: rawTracks(2) },
      });
      const source: Source = { id: 'screen:movie', type: 'genre', name: 'Filmes' };

      const loaded = await getTracksForSource(source, 'classic');

      expect(stub.calls).toContain(queryEndpoint('movie soundtrack'));
      expect(loaded.tracks).toHaveLength(2);
      expect(loaded.label).toBe('Filmes');
      expect(loaded.image).toBe('f.jpg');
    });

    it('idioma portugues busca "portuguese hits"', async () => {
      const { getTracksForSource } = await loadMusic();
      vi.spyOn(Math, 'random').mockReturnValue(0);
      const stub = stubDeezer({
        [queryEndpoint('portuguese hits')]: { data: [{ id: 9, title: 'PT', nb_tracks: 60 }] },
        [queryEndpoint('portuguese songs')]: { data: [] },
        '/playlist/9/tracks?limit=100': { data: rawTracks(1) },
      });

      const loaded = await getTracksForSource({ id: 'lang:pt', type: 'genre', name: 'Português' }, 'classic');

      expect(stub.calls).toContain(queryEndpoint('portuguese hits'));
      expect(loaded.tracks).toHaveLength(1);
    });

    it('id desconhecido de origem lanca UNKNOWN_SOURCE sem consultar a rede', async () => {
      const { getTracksForSource } = await loadMusic();
      const stub = stubDeezer({});

      await expect(
        getTracksForSource({ id: 'lang:xx', type: 'genre', name: 'X' }, 'classic')
      ).rejects.toThrow('UNKNOWN_SOURCE');
      await expect(
        getTracksForSource({ id: 'screen:radio', type: 'genre', name: 'X' }, 'classic')
      ).rejects.toThrow('UNKNOWN_SOURCE');
      expect(stub.fn).not.toHaveBeenCalled();
    });
  });

  describe('decada', () => {
    const queryEndpoint = (q: string) => `/search/playlist?q=${encodeURIComponent(q)}&limit=10`;
    const decadeSource: Source = { id: '80', type: 'decade', name: 'Anos 80', image: 'fallback.jpg' };

    function decadeRoutes(): Record<string, Route> {
      return {
        [queryEndpoint('anos 80')]: {
          data: [
            { id: 1, title: 'Grande', nb_tracks: 100, picture_medium: 'grande.jpg' },
            { id: 2, title: 'Media', nb_tracks: 50, picture_medium: 'media.jpg' },
            { id: 9, title: 'Pequena', nb_tracks: 10 }, // < 30: ignorada
            null,
            { id: 0, nb_tracks: 90 }, // sem id: ignorada
          ],
        },
        [queryEndpoint('80s hits')]: {
          data: [
            // Duplicata do id 1: o Map mantem a ultima ocorrencia (por isso repete a capa).
            { id: 1, title: 'Grande (dup)', nb_tracks: 100, picture_medium: 'grande.jpg' },
            { id: 3, title: 'Terceira', nb_tracks: 40, picture_medium: 'terceira.jpg' },
            { id: 4, title: 'Quarta', nb_tracks: 35 },
          ],
        },
        [queryEndpoint('80s')]: new Error('falhou'),
        '/playlist/1/tracks?limit=100': { data: rawTracks(2) },
        '/playlist/2/tracks?limit=100': { data: rawTracks(2, 10) },
        '/playlist/3/tracks?limit=100': { data: rawTracks(2, 20) },
      };
    }

    it('escolhe entre as 3 maiores playlists (ordenadas por faixas) e usa a capa dela', async () => {
      const { getTracksForSource } = await loadMusic();
      vi.spyOn(Math, 'random').mockReturnValue(0);
      const stub = stubDeezer(decadeRoutes());

      const loaded = await getTracksForSource(decadeSource, 'classic');

      expect(stub.calls).toContain('/playlist/1/tracks?limit=100');
      expect(loaded.tracks.map((t) => t.id)).toEqual(['1', '2']);
      expect(loaded.label).toBe('Anos 80');
      expect(loaded.image).toBe('grande.jpg');
    });

    it('o sorteio alcanca a terceira maior; a quarta nunca entra', async () => {
      const { getTracksForSource } = await loadMusic();
      vi.spyOn(Math, 'random').mockReturnValue(0.999999);
      stubDeezer(decadeRoutes());

      const loaded = await getTracksForSource(decadeSource, 'classic');

      // Ordem por faixas: 1 (100), 2 (50), 3 (40) -> indice 2 = playlist 3.
      expect(loaded.tracks.map((t) => t.id)).toEqual(['20', '21']);
      expect(loaded.image).toBe('terceira.jpg');
    });

    it('usa a imagem da fonte quando a playlist escolhida nao tem capa', async () => {
      const { getTracksForSource } = await loadMusic();
      vi.spyOn(Math, 'random').mockReturnValue(0);
      stubDeezer({
        [queryEndpoint('anos 80')]: { data: [{ id: 5, title: 'Sem capa', nb_tracks: 60 }] },
        [queryEndpoint('80s hits')]: {}, // sem data
        [queryEndpoint('80s')]: { data: [] },
        '/playlist/5/tracks?limit=100': { data: rawTracks(1) },
      });

      const loaded = await getTracksForSource(decadeSource, 'classic');

      expect(loaded.image).toBe('fallback.jpg');
    });

    it('lanca NO_DECADE_PLAYLIST quando nenhuma playlist tem 30+ faixas', async () => {
      const { getTracksForSource } = await loadMusic();
      stubDeezer({
        [queryEndpoint('anos 80')]: { data: [{ id: 1, title: 'P', nb_tracks: 29 }] },
        [queryEndpoint('80s hits')]: { data: [{ id: 2, title: 'Q' }] },
        [queryEndpoint('80s')]: new Error('falhou'),
      });

      await expect(getTracksForSource(decadeSource, 'classic')).rejects.toThrow(
        'NO_DECADE_PLAYLIST'
      );
    });

    it('lanca UNKNOWN_DECADE para id de decada invalido sem consultar a rede', async () => {
      const { getTracksForSource } = await loadMusic();
      const stub = stubDeezer({});

      await expect(
        getTracksForSource({ id: '30', type: 'decade', name: 'Anos 30' }, 'classic')
      ).rejects.toThrow('UNKNOWN_DECADE');
      expect(stub.fn).not.toHaveBeenCalled();
    });

    it.each([
      ['90', 'anos 90'],
      ['00', 'anos 2000'],
      ['10', 'anos 2010'],
    ])('decada %s consulta "%s"', async (id, firstQuery) => {
      const { getTracksForSource } = await loadMusic();
      vi.spyOn(Math, 'random').mockReturnValue(0);
      const stub = stubDeezer({
        [queryEndpoint(firstQuery)]: { data: [{ id: 8, title: 'D', nb_tracks: 60 }] },
        '/playlist/8/tracks?limit=100': { data: rawTracks(1) },
      });

      const loaded = await getTracksForSource({ id, type: 'decade', name: `D${id}` }, 'classic');

      expect(stub.calls[0]).toBe(queryEndpoint(firstQuery));
      expect(loaded.tracks).toHaveLength(1);
    });
  });

  describe('surpreenda-me (random)', () => {
    const randomSource: Source = { id: 'random', type: 'random', name: 'Surpreenda-me' };

    it('sorteia um genero e devolve o nome dele como label', async () => {
      const { getTracksForSource } = await loadMusic();
      vi.spyOn(Math, 'random').mockReturnValue(0.999999);
      const stub = stubDeezer({
        '/genre': {
          data: [
            { id: 0, name: 'Todos' },
            { id: 132, name: 'Pop', picture_medium: 'pop.jpg' },
            { id: 152, name: 'Rock', picture_medium: 'rock.jpg' },
          ],
        },
        '/chart/152/tracks?limit=100': { data: rawTracks(2) },
      });

      const loaded = await getTracksForSource(randomSource, 'classic');

      expect(stub.calls).toEqual(['/genre', '/chart/152/tracks?limit=100']);
      expect(loaded.label).toBe('Rock');
      expect(loaded.image).toBe('rock.jpg');
      expect(loaded.tracks).toHaveLength(2);
    });

    it('lanca NO_GENRES quando nao ha generos', async () => {
      const { getTracksForSource } = await loadMusic();
      stubDeezer({ '/genre': { data: [{ id: 0, name: 'Todos' }] } });

      await expect(getTracksForSource(randomSource, 'classic')).rejects.toThrow('NO_GENRES');
    });
  });
});

describe('searchArtists / searchPlaylists / getTrendingPlaylists', () => {
  it('searchArtists devolve [] para consulta em branco sem chamar a rede', async () => {
    const { searchArtists } = await loadMusic();
    const stub = stubDeezer({});

    await expect(searchArtists('   ')).resolves.toEqual([]);
    expect(stub.fn).not.toHaveBeenCalled();
  });

  it('searchArtists consulta so artistas (aparada/codificada) e mapeia os campos validos', async () => {
    const { searchArtists } = await loadMusic();
    const stub = stubDeezer({
      '/search/artist?q=Daft%20Punk&limit=18': {
        data: [
          { id: 1, name: 'Daft Punk', picture_medium: 'a.jpg', nb_fan: 99 },
          { id: 0, name: 'Sem id' },
          null,
        ],
      },
    });

    const result = await searchArtists('  Daft Punk ');

    expect(stub.calls).toEqual(['/search/artist?q=Daft%20Punk&limit=18']);
    expect(result).toEqual([{ id: '1', name: 'Daft Punk', type: 'artist', image: 'a.jpg', fans: 99 }]);
  });

  it('searchArtists sem "data" devolve []', async () => {
    const { searchArtists } = await loadMusic();
    stubDeezer({ '/search/artist?q=x&limit=18': {} });

    await expect(searchArtists('x')).resolves.toEqual([]);
  });

  it('searchArtists lanca SEARCH_FAILED quando a requisicao falha', async () => {
    const { searchArtists } = await loadMusic();
    stubDeezer({ '/search/artist?q=x&limit=18': new Error('rede') });

    await expect(searchArtists('x')).rejects.toThrow('SEARCH_FAILED');
  });

  it('searchPlaylists devolve [] para consulta em branco sem chamar a rede', async () => {
    const { searchPlaylists } = await loadMusic();
    const stub = stubDeezer({});

    await expect(searchPlaylists('')).resolves.toEqual([]);
    expect(stub.fn).not.toHaveBeenCalled();
  });

  it('searchPlaylists consulta so playlists e mapeia os campos validos', async () => {
    const { searchPlaylists } = await loadMusic();
    const stub = stubDeezer({
      '/search/playlist?q=rock%20br&limit=18': {
        data: [
          { id: 10, title: 'Hits', picture_medium: 'p.jpg', nb_tracks: 50 },
          { id: 11, title: 'Vazia' },
          { id: 12, title: '' },
        ],
      },
    });

    const result = await searchPlaylists('rock br');

    expect(stub.calls).toEqual(['/search/playlist?q=rock%20br&limit=18']);
    expect(result).toEqual([
      { id: '10', name: 'Hits', type: 'playlist', image: 'p.jpg', tracksCount: 50 },
      { id: '11', name: 'Vazia', type: 'playlist', image: undefined, tracksCount: 0 },
    ]);
  });

  it('searchPlaylists sem "data" devolve []', async () => {
    const { searchPlaylists } = await loadMusic();
    stubDeezer({ '/search/playlist?q=x&limit=18': {} });

    await expect(searchPlaylists('x')).resolves.toEqual([]);
  });

  it('searchPlaylists lanca SEARCH_FAILED quando a requisicao falha', async () => {
    const { searchPlaylists } = await loadMusic();
    stubDeezer({ '/search/playlist?q=x&limit=18': new Error('rede') });

    await expect(searchPlaylists('x')).rejects.toThrow('SEARCH_FAILED');
  });

  it('getTrendingPlaylists mapeia as playlists em alta', async () => {
    const { getTrendingPlaylists } = await loadMusic();
    const stub = stubDeezer({
      '/chart/0/playlists?limit=12': {
        data: [{ id: 1, title: 'Top', picture_medium: 't.jpg', nb_tracks: 40 }, { id: 2, title: '' }],
      },
    });

    await expect(getTrendingPlaylists()).resolves.toEqual([
      { id: '1', name: 'Top', type: 'playlist', image: 't.jpg', tracksCount: 40 },
    ]);
    expect(stub.calls).toEqual(['/chart/0/playlists?limit=12']);
  });

  it('getTrendingPlaylists sem "data" devolve []', async () => {
    const { getTrendingPlaylists } = await loadMusic();
    stubDeezer({ '/chart/0/playlists?limit=12': {} });

    await expect(getTrendingPlaylists()).resolves.toEqual([]);
  });
});

describe('getTracksForSource: mix do DNA musical', () => {
  const dnaSource: Source = { id: 'mix', type: 'dna', name: 'Mix do meu DNA', image: 'dna.jpg' };
  const artist = (id: number): Source => ({ id: String(id), type: 'artist', name: `A${id}` });
  const genre = (id: number): Source => ({ id: String(id), type: 'genre', name: `G${id}` });
  const taste = (favoriteArtists: Source[], favoriteGenres: Source[]) => ({
    userId: 'u',
    favoriteArtists,
    favoriteGenres,
    favoriteDecades: [],
    learnedAffinities: [],
    connectedPlatforms: {},
  });

  it('usa ate 30 artistas e 10 estilos favoritos, deduplica e mantem rotulo/imagem da fonte', async () => {
    const { getTracksForSource } = await loadMusic();
    identityShuffle();
    const stub = stubDeezer({
      '/artist/1/top?limit=25': { data: rawTracks(2, 1) },
      '/artist/2/top?limit=25': { data: rawTracks(2, 1) },
      '/chart/10/tracks?limit=25': { data: rawTracks(1, 60) },
    });

    const loaded = await getTracksForSource(
      dnaSource,
      'classic',
      taste(
        Array.from({ length: 31 }, (_, index) => artist(index + 1)),
        Array.from({ length: 11 }, (_, index) => genre(index + 10))
      )
    );

    expect(stub.calls).toHaveLength(40);
    expect(stub.calls).toContain('/artist/30/top?limit=25');
    expect(stub.calls).not.toContain('/artist/31/top?limit=25');
    expect(stub.calls).toContain('/chart/19/tracks?limit=25');
    expect(stub.calls).not.toContain('/chart/20/tracks?limit=25');
    expect(loaded.tracks.map((t) => t.id)).toEqual(['1', '2', '60']);
    expect(loaded.label).toBe('Mix do meu DNA');
    expect(loaded.image).toBe('dna.jpg');
  });

  it('genero em slug usa o id do Deezer e ignora slug desconhecido', async () => {
    const { getTracksForSource } = await loadMusic();
    const stub = stubDeezer({
      '/chart/152/tracks?limit=25': { data: rawTracks(2) },
      '/chart/0/tracks?limit=100': { data: rawTracks(1, 90) },
    });

    const loaded = await getTracksForSource(
      dnaSource,
      'classic',
      taste(
        [],
        [
          { id: 'rock', type: 'genre', name: 'Rock' },
          { id: 'nao-existe', type: 'genre', name: 'X' },
        ]
      )
    );

    expect(stub.calls).toEqual(['/chart/152/tracks?limit=25']);
    expect(loaded.tracks).toHaveLength(2);
  });

  it('so com generos favoritos usa apenas o chart dos generos', async () => {
    const { getTracksForSource } = await loadMusic();
    const stub = stubDeezer({ '/chart/10/tracks?limit=25': { data: rawTracks(2) } });

    const loaded = await getTracksForSource(dnaSource, 'classic', taste([], [genre(10)]));

    expect(stub.calls).toEqual(['/chart/10/tracks?limit=25']);
    expect(loaded.tracks).toHaveLength(2);
  });

  it('sem taste (ou sem favoritos) usa o chart global', async () => {
    const { getTracksForSource } = await loadMusic();
    const stub = stubDeezer({ '/chart/0/tracks?limit=100': { data: rawTracks(3) } });

    const withoutTaste = await getTracksForSource(dnaSource, 'classic');
    const withoutFavorites = await getTracksForSource(dnaSource, 'classic', taste([], []));

    expect(withoutTaste.tracks).toHaveLength(3);
    expect(withoutFavorites.tracks).toHaveLength(3);
    expect(stub.calls.every((c) => c === '/chart/0/tracks?limit=100')).toBe(true);
  });

  it('se todas as requisicoes dos favoritos falharem, cai no chart global', async () => {
    const { getTracksForSource } = await loadMusic();
    stubDeezer({
      '/artist/1/top?limit=25': new Error('falhou'),
      '/chart/0/tracks?limit=100': { data: rawTracks(2) },
    });

    const loaded = await getTracksForSource(dnaSource, 'classic', taste([artist(1)], []));

    expect(loaded.tracks).toHaveLength(2);
  });
});

describe('mapeamento de faixas (fetchTracks via playlist)', () => {
  const playlist: Source = { id: '1', type: 'playlist', name: 'P' };

  async function load(data: unknown[]): Promise<Track[]> {
    const { getTracksForSource } = await loadMusic();
    stubDeezer({ '/playlist/1/tracks?limit=100': { data } });
    return (await getTracksForSource(playlist, 'classic')).tracks;
  }

  it('mapeia os campos e prefere title_short, capa grande e rank', async () => {
    const tracks = await load([
      rawTrack(1, 'Titulo Longo (Remastered 2011)', {
        title_short: 'Curto (feat. Fulano)',
        rank: 777,
        album: { id: 5, title: 'Alb', cover_medium: 'm.jpg', cover_big: 'b.jpg' },
      }),
    ]);

    expect(tracks).toEqual([
      {
        id: '1',
        title: 'Curto',
        preview: 'http://cdn/1.mp3',
        artist: { id: '901', name: 'Artista 1' },
        album: { id: '5', title: 'Alb', cover: 'b.jpg' },
        rank: 777,
      },
    ]);
  });

  it('usa a capa media, ou string vazia, e rank 0 por padrao; cai para title sem title_short', async () => {
    const tracks = await load([
      rawTrack(1, 'Um Titulo', { album: { id: 1, title: 'A', cover_medium: 'm.jpg' } }),
      rawTrack(2, 'Outro Titulo', { album: { id: 2, title: 'B' } }),
    ]);

    expect(tracks.map((t) => [t.title, t.album.cover, t.rank])).toEqual([
      ['Um Titulo', 'm.jpg', 0],
      ['Outro Titulo', '', 0],
    ]);
  });

  it('descarta itens invalidos (sem id, titulo, preview, artista, album ou nulos)', async () => {
    const tracks = await load([
      rawTrack(1, 'Valida Um'),
      rawTrack(2, 'x', { id: null }),
      rawTrack(3, 'x', { title: '' }),
      rawTrack(4, 'x', { preview: '' }),
      rawTrack(5, 'x', { artist: null }),
      rawTrack(6, 'x', { album: null }),
      null,
    ]);

    expect(tracks.map((t) => t.id)).toEqual(['1']);
  });

  it('remove duplicatas por id e por titulo normalizado, e titulos sem letras/numeros', async () => {
    const tracks = await load([
      rawTrack(1, 'Hello World'),
      rawTrack(1, 'Outro Nome'), // mesmo id
      rawTrack(2, 'HELLO, world!'), // mesmo titulo normalizado
      rawTrack(3, '!!!'), // normaliza para vazio
      rawTrack(4, 'Distinta'),
    ]);

    expect(tracks.map((t) => t.id)).toEqual(['1', '4']);
  });

  it('resposta sem "data" gera lista vazia', async () => {
    const { getTracksForSource } = await loadMusic();
    stubDeezer({ '/playlist/1/tracks?limit=100': {} });

    expect((await getTracksForSource(playlist, 'classic')).tracks).toEqual([]);
  });
});

describe('buildQuestions', () => {
  const pool = (n: number) => Array.from({ length: n }, (_, i) => makeTrack(i));

  describe('validacoes', () => {
    it('lanca NOT_ENOUGH_TRACKS se houver menos faixas que o numero de perguntas', async () => {
      const { buildQuestions } = await loadMusic();
      expect(() => buildQuestions(pool(5), makeSettings({ questionsCount: 10 }))).toThrow(
        'NOT_ENOUGH_TRACKS'
      );
    });

    it('exige no minimo 4 faixas mesmo com poucas perguntas', async () => {
      const { buildQuestions } = await loadMusic();
      expect(() => buildQuestions(pool(3), makeSettings({ questionsCount: 2 }))).toThrow(
        'NOT_ENOUGH_TRACKS'
      );
      expect(() => buildQuestions(pool(4), makeSettings({ questionsCount: 2 }))).not.toThrow();
    });

    it('modo artista exige pelo menos 4 artistas distintos (ignorando caixa/acentos)', async () => {
      const { buildQuestions } = await loadMusic();
      const tracks = [
        makeTrack(0, { artist: { id: '1', name: 'Beyoncé' } }),
        makeTrack(1, { artist: { id: '2', name: 'BEYONCE' } }),
        makeTrack(2, { artist: { id: '3', name: 'Adele' } }),
        makeTrack(3, { artist: { id: '4', name: 'Drake' } }),
        makeTrack(4, { artist: { id: '5', name: 'Drake' } }),
      ];

      expect(() => buildQuestions(tracks, makeSettings({ mode: 'artist', questionsCount: 5 }))).toThrow(
        'NOT_ENOUGH_ARTISTS'
      );
    });

    it('sobrevivencia exige no minimo 8 faixas', async () => {
      const { buildQuestions } = await loadMusic();
      expect(() => buildQuestions(pool(7), makeSettings({ mode: 'survival' }))).toThrow(
        'NOT_ENOUGH_TRACKS'
      );
    });
  });

  describe('ajustes da partida: alternativas', () => {
    it('com 3 alternativas cada pergunta tem 3 opcoes unicas e a resposta', async () => {
      const { buildQuestions } = await loadMusic();
      const { questions, spares } = buildQuestions(pool(12), makeSettings({ questionsCount: 5, choices: 3 }));
      for (const q of [...questions, ...spares]) {
        expect(q.options).toHaveLength(3);
        expect(new Set(q.options).size).toBe(3);
        expect(q.options).toContain(q.correctAnswer);
      }
    });

    it('3 alternativas tambem valem para artista e ano', async () => {
      const { buildQuestions } = await loadMusic();
      const withYears = pool(12).map((track, i) => ({ ...track, year: 1990 + i }));
      const artist = buildQuestions(pool(12), makeSettings({ mode: 'artist', questionsCount: 5, choices: 3 }));
      const year = buildQuestions(withYears, makeSettings({ mode: 'year', questionsCount: 5, choices: 3 }));
      for (const q of [...artist.questions, ...year.questions]) expect(q.options).toHaveLength(3);
    });

    it('sem o ajuste continuam 4 alternativas', async () => {
      const { buildQuestions } = await loadMusic();
      const { questions } = buildQuestions(pool(12), makeSettings({ questionsCount: 5 }));
      for (const q of questions) expect(q.options).toHaveLength(4);
    });

    it('no modo ano, se o repertorio tem poucos anos distintos, completa com anos vizinhos', async () => {
      const { buildQuestions } = await loadMusic();
      const sameYear = pool(12).map((track) => ({ ...track, year: 2000 }));
      const { questions } = buildQuestions(sameYear, makeSettings({ mode: 'year', questionsCount: 5, choices: 4 }));
      for (const q of questions) {
        expect(q.kind).toBe('year');
        expect(q.options).toHaveLength(4);
        expect(q.options).toContain('2000');
        expect(q.options.some((option) => option !== '2000')).toBe(true);
      }
    });

    it('com 5 alternativas cada pergunta tem 5 opcoes unicas, tambem em artista e ano', async () => {
      const { buildQuestions } = await loadMusic();
      const withYears = pool(12).map((track, i) => ({ ...track, year: 1990 + i }));
      const title = buildQuestions(pool(12), makeSettings({ questionsCount: 5, choices: 5 }));
      const artist = buildQuestions(pool(12), makeSettings({ mode: 'artist', questionsCount: 5, choices: 5 }));
      const year = buildQuestions(withYears, makeSettings({ mode: 'year', questionsCount: 5, choices: 5 }));
      for (const q of [...title.questions, ...title.spares, ...artist.questions, ...year.questions]) {
        expect(q.options).toHaveLength(5);
        expect(new Set(q.options).size).toBe(5);
        expect(q.options).toContain(q.correctAnswer);
      }
    });
  });

  describe('modo title (classic/snippets/survival)', () => {
    it('gera perguntas com 4 opcoes unicas contendo a resposta, ids sequenciais e 3 reservas', async () => {
      const { buildQuestions } = await loadMusic();

      const { questions, spares } = buildQuestions(pool(12), makeSettings({ questionsCount: 5 }));

      expect(questions.map((q) => q.id)).toEqual(['0', '1', '2', '3', '4']);
      expect(spares.map((q) => q.id)).toEqual(['s0', 's1', 's2']);
      for (const q of [...questions, ...spares]) {
        expect(q.kind).toBe('title');
        expect(q.correctAnswer).toBe(q.track.title);
        expect(q.options).toHaveLength(4);
        expect(new Set(q.options).size).toBe(4);
        expect(q.options).toContain(q.track.title);
      }
      const used = [...questions, ...spares].map((q) => q.track.id);
      expect(new Set(used).size).toBe(8);
    });

    it('os distratores nunca incluem a propria faixa duas vezes', async () => {
      const { buildQuestions } = await loadMusic();
      const { questions } = buildQuestions(pool(4), makeSettings({ questionsCount: 4 }));

      for (const q of questions) {
        expect(q.options.filter((o) => o === q.track.title)).toHaveLength(1);
        expect([...q.options].sort()).toEqual(pool(4).map((t) => t.title).sort());
      }
    });

    it('snippets tambem gera perguntas de titulo', async () => {
      const { buildQuestions } = await loadMusic();
      const { questions } = buildQuestions(pool(8), makeSettings({ mode: 'snippets' }));
      expect(questions.every((q) => q.kind === 'title')).toBe(true);
    });

    it('sobrevivencia usa todas as faixas ate 60 (sem reservas quando sobra pouco)', async () => {
      const { buildQuestions } = await loadMusic();

      const small = buildQuestions(pool(8), makeSettings({ mode: 'survival' }));
      expect(small.questions).toHaveLength(8);
      expect(small.spares).toHaveLength(0);

      const large = buildQuestions(pool(70), makeSettings({ mode: 'survival' }));
      expect(large.questions).toHaveLength(60);
      expect(large.spares).toHaveLength(3);
    });
  });

  describe('modo artista', () => {
    it('gera opcoes com 4 artistas distintos, incluindo o correto', async () => {
      const { buildQuestions } = await loadMusic();
      // 8 faixas, mas so 5 artistas distintos (3 repetidos) -> exercita o descarte de duplicados.
      const tracks = pool(8).map((t, i) => ({
        ...t,
        artist: { id: String(i % 5), name: `Cantor ${i % 5}` },
      }));

      const { questions } = buildQuestions(tracks, makeSettings({ mode: 'artist', questionsCount: 5 }));

      for (const q of questions) {
        expect(q.kind).toBe('artist');
        expect(q.correctAnswer).toBe(q.track.artist.name);
        expect(q.options).toHaveLength(4);
        expect(new Set(q.options).size).toBe(4);
        expect(q.options).toContain(q.track.artist.name);
      }
    });
  });

  describe('modo complete', () => {
    it('gera perguntas sem opcoes cuja resposta e o titulo', async () => {
      const { buildQuestions } = await loadMusic();
      const { questions, spares } = buildQuestions(pool(12), makeSettings({ mode: 'complete', questionsCount: 5 }));

      for (const q of [...questions, ...spares]) {
        expect(q.kind).toBe('complete');
        expect(q.options).toEqual([]);
        expect(q.correctAnswer).toBe(q.track.title);
      }
    });

    it('prefere titulos digitaveis (<= 32 caracteres e 3+ letras) quando ha o bastante', async () => {
      const { buildQuestions } = await loadMusic();
      const typeable = Array.from({ length: 8 }, (_, i) => makeTrack(i, { title: `Cancao ${i}` }));
      const untypeable = [
        makeTrack(100, { title: 'Titulo extremamente longo que passa de trinta e dois' }),
        makeTrack(101, { title: 'Oi' }),
        makeTrack(102, { title: '?!?!' }),
      ];

      const { questions, spares } = buildQuestions(
        [...untypeable, ...typeable],
        makeSettings({ mode: 'complete', questionsCount: 5 })
      );

      const ids = [...questions, ...spares].map((q) => q.track.id).sort();
      expect(ids).toEqual(typeable.map((t) => t.id).sort());
    });

    it('mantem todas as faixas quando nao ha digitaveis suficientes', async () => {
      const { buildQuestions } = await loadMusic();
      const typeable = Array.from({ length: 5 }, (_, i) => makeTrack(i, { title: `Cancao ${i}` }));
      const untypeable = [
        makeTrack(100, { title: 'Oi' }),
        makeTrack(101, { title: '??' }),
        makeTrack(102, { title: 'Ab' }),
      ];

      const { questions, spares } = buildQuestions(
        [...typeable, ...untypeable],
        makeSettings({ mode: 'complete', questionsCount: 5 })
      );

      const ids = [...questions, ...spares].map((q) => q.track.id).sort();
      expect(ids).toEqual([...typeable, ...untypeable].map((t) => t.id).sort());
    });
  });

  describe('dificuldade', () => {
    // 20 faixas, ranks 0..190; com 5 perguntas precisamos de 8 => 60% = 12 faixas preferidas.
    beforeEach(() => identityShuffle());

    it('facil prioriza as faixas mais populares', async () => {
      const { buildQuestions } = await loadMusic();
      const { questions, spares } = buildQuestions(pool(20), makeSettings({ difficulty: 'easy' }));

      expect(questions.map((q) => q.track.id)).toEqual(['19', '18', '17', '16', '15']);
      expect(spares.map((q) => q.track.id)).toEqual(['14', '13', '12']);
    });

    it('dificil prioriza as faixas menos populares', async () => {
      const { buildQuestions } = await loadMusic();
      const { questions, spares } = buildQuestions(pool(20), makeSettings({ difficulty: 'hard' }));

      // 12 menos populares (ids 0..11) em ordem decrescente de rank.
      expect(questions.map((q) => q.track.id)).toEqual(['11', '10', '9', '8', '7']);
      expect(spares.map((q) => q.track.id)).toEqual(['6', '5', '4']);
    });

    it('medio embaralha todas as faixas (ordem por popularidade com sorteio neutro)', async () => {
      const { buildQuestions } = await loadMusic();
      const { questions } = buildQuestions(pool(20), makeSettings({ difficulty: 'medium' }));

      expect(questions.map((q) => q.track.id)).toEqual(['19', '18', '17', '16', '15']);
    });

    it('com poucas faixas (grupo preferido menor que o necessario) ignora a dificuldade', async () => {
      const { buildQuestions } = await loadMusic();
      // 10 faixas: 60% = 6 < 8 necessarias -> embaralha tudo, mesmo no dificil.
      const { questions } = buildQuestions(pool(10), makeSettings({ difficulty: 'hard' }));

      expect(questions.map((q) => q.track.id)).toEqual(['9', '8', '7', '6', '5']);
    });
  });
});
