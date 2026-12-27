// Testes da Edge Function `match-create` (Deno) executada em Node via mocks de Deno/supabase-js.
import { createClient } from '../../../mocks/esm-supabase-js';

type Handler = (req: Request) => Response | Promise<Response>;

interface Track {
  id: number;
  title: string;
  title_short?: string;
  preview?: string;
  artist?: { id: number; name: string };
  album?: { id: number; title: string; cover_medium?: string };
}

interface RoundPayload {
  trackId: string;
  previewUrl: string;
  coverUrl: string;
  kind: 'title' | 'artist';
  options: string[];
  limitMs: number;
  correctAnswer: string;
  title: string;
  artistName: string;
  albumTitle: string;
  releaseYear: string;
}

const envMap: Record<string, string> = {
  SUPABASE_URL: 'https://proj.supabase.test',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
};

let handler: Handler;
const rpc = vi.fn();

beforeAll(async () => {
  (globalThis as unknown as { Deno: unknown }).Deno = {
    env: { get: (key: string) => envMap[key] },
    serve: (h: Handler) => {
      handler = h;
    },
  };
  await import('../../../../supabase/functions/match-create/index');
});

afterAll(() => {
  delete (globalThis as unknown as { Deno?: unknown }).Deno;
});

let seed = 1;
beforeEach(() => {
  // Math.random deterministico (LCG) para embaralhamentos reproduziveis.
  seed = 1;
  vi.spyOn(Math, 'random').mockImplementation(() => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  });
  rpc.mockReset();
  rpc.mockResolvedValue({ error: null });
  (createClient as ReturnType<typeof vi.fn>).mockReset();
  (createClient as ReturnType<typeof vi.fn>).mockReturnValue({ rpc });
});

afterEach(() => {
  vi.mocked(Math.random).mockRestore();
});

const makeTrack = (i: number, overrides: Partial<Track> = {}): Track => ({
  id: i,
  title: `Title ${i}`,
  title_short: `Short ${i}`,
  preview: `https://cdn/preview/${i}.mp3`,
  artist: { id: i, name: `Artist ${i}` },
  album: { id: i, title: `Album ${i}`, cover_medium: `https://cdn/cover/${i}.jpg` },
  ...overrides,
});

const tracks = (n: number, from = 1): Track[] => Array.from({ length: n }, (_, k) => makeTrack(from + k));

type Routed = Response | (() => Response | Promise<Response>);

function jsonRes(body: unknown, ok = true): Response {
  return { ok, json: async () => body } as unknown as Response;
}

/** fetch com rotas exatas; detalhes de faixa (`/track/ID`) respondem 2001 por padrao. */
function stubFetch(routes: Record<string, Routed>) {
  const fn = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const hit = routes[url];
    if (hit !== undefined) return typeof hit === 'function' ? hit() : hit;
    if (url.startsWith('https://api.deezer.com/track/')) return jsonRes({ release_date: '2001-05-06' });
    throw new Error(`rota nao prevista: ${url}`);
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

async function call(body: unknown, method = 'POST'): Promise<Response> {
  const init: RequestInit = method === 'POST' ? { method, body: JSON.stringify(body) } : { method };
  return handler(new Request('http://edge.test/match-create', init));
}

function sentRounds(): RoundPayload[] {
  return rpc.mock.calls[0][1].p_rounds as RoundPayload[];
}

describe('match-create: preflight e cabecalhos', () => {
  it('OPTIONS responde "ok" com cabecalhos CORS sem tocar no banco', async () => {
    const res = await call(undefined, 'OPTIONS');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('ok');
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(res.headers.get('Access-Control-Allow-Headers')).toBe(
      'authorization, x-client-info, apikey, content-type'
    );
    expect(createClient).not.toHaveBeenCalled();
  });
});

describe('match-create: fontes de faixas', () => {
  it('chart (padrao): sorteia 10 rodadas de titulo, filtra faixas sem preview e grava via RPC', async () => {
    const fetchFn = stubFetch({
      'https://api.deezer.com/chart/0/tracks?limit=60': jsonRes({
        data: [...tracks(12), makeTrack(99, { preview: '' }), makeTrack(98, { preview: undefined })],
      }),
    });
    const source = { id: 'chart', type: 'chart', name: 'Top' };

    const res = await call({ matchId: 'm1', source });

    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('application/json');
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(await res.json()).toEqual({ ok: true, count: 10 });
    expect(createClient).toHaveBeenCalledWith('https://proj.supabase.test', 'service-key');
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc.mock.calls[0][0]).toBe('seed_match_rounds');
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_match_id: 'm1', p_selected_source: source });

    const rounds = sentRounds();
    expect(rounds).toHaveLength(10);
    const ids = rounds.map((r) => r.trackId);
    expect(new Set(ids).size).toBe(10);
    expect(ids).not.toContain('99');
    expect(ids).not.toContain('98');
    for (const r of rounds) {
      const n = Number(r.trackId);
      expect(r).toMatchObject({
        previewUrl: `https://cdn/preview/${n}.mp3`,
        coverUrl: `https://cdn/cover/${n}.jpg`,
        kind: 'title',
        limitMs: 10000,
        correctAnswer: `Short ${n}`,
        title: `Short ${n}`,
        artistName: `Artist ${n}`,
        albumTitle: `Album ${n}`,
        releaseYear: '2001',
      });
      expect(r.options).toHaveLength(4);
      expect(new Set(r.options).size).toBe(4);
      expect(r.options).toContain(r.correctAnswer);
    }
    expect(String(fetchFn.mock.calls[0][0])).toBe('https://api.deezer.com/chart/0/tracks?limit=60');
  });

  it('artist: busca o top do artista e gera rodadas de artista com limite/qtd customizados', async () => {
    stubFetch({
      'https://api.deezer.com/artist/27/top?limit=50': jsonRes({ data: tracks(8) }),
    });

    const res = await call({
      matchId: 'm2',
      source: { id: '27', type: 'artist', name: 'Daft Punk' },
      questionsCount: 5,
      mode: 'artist',
      limitMs: 7000,
    });

    expect(await res.json()).toEqual({ ok: true, count: 5 });
    for (const r of sentRounds()) {
      expect(r.kind).toBe('artist');
      expect(r.limitMs).toBe(7000);
      expect(r.correctAnswer).toBe(r.artistName);
      expect(r.options).toHaveLength(4);
      expect(r.options).toContain(r.artistName);
      expect(r.options.every((o) => o.startsWith('Artist '))).toBe(true);
    }
  });

  it('artist com um so nome busca parecidos para trazer mais faixas', async () => {
    const same = (i: number) => makeTrack(i, { artist: { id: 27, name: 'Daft Punk' } });
    stubFetch({
      'https://api.deezer.com/artist/27/top?limit=50': jsonRes({ data: [same(1), same(2), same(3), same(4)] }),
      'https://api.deezer.com/artist/27/related?limit=6': jsonRes({ data: [{ id: 40 }, { id: 41 }] }),
      'https://api.deezer.com/artist/40/top?limit=15': jsonRes({ data: [makeTrack(400), makeTrack(401)] }),
      'https://api.deezer.com/artist/41/top?limit=15': jsonRes({ data: [makeTrack(410)] }),
    });

    const res = await call({
      matchId: 'm-related',
      source: { id: '27', type: 'artist', name: 'Daft Punk' },
      questionsCount: 7,
      mode: 'artist',
    });

    expect(await res.json()).toEqual({ ok: true, count: 7 });
    const names = new Set(sentRounds().map((r) => r.artistName));
    expect(names.size).toBeGreaterThan(1);
  });

  it('artist: se a busca de parecidos falhar, segue so com o top', async () => {
    const same = (i: number) => makeTrack(i, { artist: { id: 27, name: 'Daft Punk' } });
    stubFetch({
      'https://api.deezer.com/artist/27/top?limit=50': jsonRes({ data: [same(1), same(2), same(3), same(4), same(5)] }),
      'https://api.deezer.com/artist/27/related?limit=6': () => {
        throw new Error('rede');
      },
    });
    const res = await call({
      matchId: 'm-related-fail',
      source: { id: '27', type: 'artist', name: 'Daft Punk' },
      questionsCount: 5,
      mode: 'artist',
    });
    expect(await res.json()).toEqual({ ok: true, count: 5 });
  });

  it('artist: top sem data, nomes vazios e parecidos sem data ainda tentam completar', async () => {
    const nameless = (i: number) => makeTrack(i, { artist: undefined });
    stubFetch({
      'https://api.deezer.com/artist/27/top?limit=50': jsonRes({}),
      'https://api.deezer.com/artist/27/related?limit=6': jsonRes({}),
    });
    const empty = await call({
      matchId: 'm-empty-top',
      source: { id: '27', type: 'artist', name: 'Daft Punk' },
      questionsCount: 5,
      mode: 'artist',
    });
    expect(await empty.json()).toEqual({ error: 'NOT_ENOUGH_TRACKS' });

    stubFetch({
      'https://api.deezer.com/artist/28/top?limit=50': jsonRes({ data: [nameless(1), nameless(2), nameless(3), nameless(4)] }),
      'https://api.deezer.com/artist/28/related?limit=6': jsonRes({ data: [{ id: 50 }] }),
      'https://api.deezer.com/artist/50/top?limit=15': jsonRes({}),
    });
    const relatedEmpty = await call({
      matchId: 'm-related-empty',
      source: { id: '28', type: 'artist', name: 'Nameless' },
      questionsCount: 5,
      mode: 'artist',
    });
    expect(await relatedEmpty.json()).toEqual({ ok: true, count: 4 });
  });

  it('artist: falha no top de um parecido nao derruba o restante', async () => {
    const same = (i: number) => makeTrack(i, { artist: { id: 27, name: 'Daft Punk' } });
    stubFetch({
      'https://api.deezer.com/artist/27/top?limit=50': jsonRes({ data: [same(1), same(2), same(3), same(4)] }),
      'https://api.deezer.com/artist/27/related?limit=6': jsonRes({ data: [{ id: 40 }, { id: 41 }] }),
      'https://api.deezer.com/artist/40/top?limit=15': () => {
        throw new Error('top');
      },
      'https://api.deezer.com/artist/41/top?limit=15': jsonRes({ data: [makeTrack(410), makeTrack(411), makeTrack(412)] }),
    });
    const res = await call({
      matchId: 'm-related-top-fail',
      source: { id: '27', type: 'artist', name: 'Daft Punk' },
      questionsCount: 7,
      mode: 'artist',
    });
    expect(await res.json()).toEqual({ ok: true, count: 7 });
  });

  it('playlist: usa o endpoint de faixas da playlist', async () => {
    const fetchFn = stubFetch({
      'https://api.deezer.com/playlist/555/tracks?limit=60': jsonRes({ data: tracks(6) }),
    });
    const res = await call({
      matchId: 'm3',
      source: { id: '555', type: 'playlist', name: 'PL' },
      questionsCount: 3,
    });
    expect(await res.json()).toEqual({ ok: true, count: 3 });
    expect(String(fetchFn.mock.calls[0][0])).toBe('https://api.deezer.com/playlist/555/tracks?limit=60');
  });

  it('genre: sorteia ate 6 artistas do genero, busca o top de cada e junta as faixas com preview', async () => {
    const genreArtists = Array.from({ length: 9 }, (_, i) => ({ id: 100 + i }));
    const routes: Record<string, Routed> = {
      'https://api.deezer.com/genre/152/artists': jsonRes({ data: genreArtists }),
    };
    for (const a of genreArtists) {
      routes[`https://api.deezer.com/artist/${a.id}/top?limit=10`] = jsonRes({
        data: [makeTrack(a.id * 10), makeTrack(a.id * 10 + 1, { preview: '' })],
      });
    }
    const fetchFn = stubFetch(routes);

    const res = await call({
      matchId: 'm4',
      source: { id: '152', type: 'genre', name: 'Rock' },
      questionsCount: 20,
    });

    expect(await res.json()).toEqual({ ok: true, count: 6 });
    const topCalls = fetchFn.mock.calls
      .map((c) => String(c[0]))
      .filter((u) => u.includes('/top?limit=10'));
    expect(topCalls).toHaveLength(6);
    expect(new Set(topCalls).size).toBe(6);
    // Faixas sem preview nunca chegam as rodadas.
    expect(sentRounds().every((r) => Number(r.trackId) % 10 === 0)).toBe(true);
  });

  it('genre sem dados de artistas (resposta nula) resulta em NOT_ENOUGH_TRACKS', async () => {
    stubFetch({ 'https://api.deezer.com/genre/1/artists': jsonRes(null) });
    const res = await call({ matchId: 'm', source: { id: '1', type: 'genre', name: 'G' } });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'NOT_ENOUGH_TRACKS' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('genre: top de artista com resposta nula conta como lista vazia', async () => {
    stubFetch({
      'https://api.deezer.com/genre/1/artists': jsonRes({ data: [{ id: 7 }] }),
      'https://api.deezer.com/artist/7/top?limit=10': jsonRes(null),
    });
    const res = await call({ matchId: 'm', source: { id: '1', type: 'genre', name: 'G' } });
    expect(await res.json()).toEqual({ error: 'NOT_ENOUGH_TRACKS' });
  });
});

describe('match-create: validacao de faixas e erros', () => {
  it('menos de 4 faixas com preview lanca NOT_ENOUGH_TRACKS (400 + CORS)', async () => {
    stubFetch({
      'https://api.deezer.com/chart/0/tracks?limit=60': jsonRes({
        data: [...tracks(3), makeTrack(50, { preview: '' })],
      }),
    });
    const res = await call({ matchId: 'm', source: { id: 'chart', type: 'chart' } });
    expect(res.status).toBe(400);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(res.headers.get('Content-Type')).toBe('application/json');
    expect(await res.json()).toEqual({ error: 'NOT_ENOUGH_TRACKS' });
  });

  it('resposta da Deezer sem "data" tambem vira NOT_ENOUGH_TRACKS', async () => {
    stubFetch({ 'https://api.deezer.com/chart/0/tracks?limit=60': jsonRes(null) });
    const res = await call({ matchId: 'm', source: { id: 'chart', type: 'chart' } });
    expect(await res.json()).toEqual({ error: 'NOT_ENOUGH_TRACKS' });
  });

  it('exatamente 4 faixas e suficiente e limita a quantidade de rodadas', async () => {
    stubFetch({ 'https://api.deezer.com/chart/0/tracks?limit=60': jsonRes({ data: tracks(4) }) });
    const res = await call({ matchId: 'm', source: { id: 'chart', type: 'chart' }, questionsCount: 10 });
    expect(await res.json()).toEqual({ ok: true, count: 4 });
  });

  it('erro do RPC vira resposta 400 com a mensagem', async () => {
    stubFetch({ 'https://api.deezer.com/chart/0/tracks?limit=60': jsonRes({ data: tracks(5) }) });
    rpc.mockResolvedValue({ error: { message: 'match nao encontrado' } });
    const res = await call({ matchId: 'm', source: { id: 'chart', type: 'chart' } });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'match nao encontrado' });
  });

  it('corpo JSON invalido responde 400 com a mensagem do erro', async () => {
    const res = await handler(new Request('http://edge.test', { method: 'POST', body: '{nao-json' }));
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(typeof body.error).toBe('string');
    expect(body.error.length).toBeGreaterThan(0);
  });

  it('falha de rede com valor nao-Error responde MATCH_CREATE_FAILED', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue('offline'));
    const res = await call({ matchId: 'm', source: { id: 'chart', type: 'chart' } });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'MATCH_CREATE_FAILED' });
  });
});

describe('match-create: montagem das rodadas', () => {
  it('usa fallbacks: title sem title_short, artista/album ausentes, e ignora respostas vazias no pool', async () => {
    const data: Track[] = [
      makeTrack(1, { title_short: undefined, title: 'So Titulo' }),
      makeTrack(2, { artist: undefined, album: undefined }),
      makeTrack(3),
      makeTrack(4),
    ];
    stubFetch({ 'https://api.deezer.com/chart/0/tracks?limit=60': jsonRes({ data }) });

    await call({ matchId: 'm', source: { id: 'chart', type: 'chart' }, questionsCount: 4 });

    const byId = new Map(sentRounds().map((r) => [r.trackId, r]));
    expect(byId.get('1')).toMatchObject({ title: 'So Titulo', correctAnswer: 'So Titulo' });
    expect(byId.get('2')).toMatchObject({
      artistName: 'Unknown',
      coverUrl: '',
      albumTitle: '',
      correctAnswer: 'Short 2',
    });
  });

  it('modo artist sem artista usa "Unknown" e exclui nomes vazios das alternativas', async () => {
    const data: Track[] = [makeTrack(1, { artist: undefined }), makeTrack(2), makeTrack(3), makeTrack(4)];
    stubFetch({ 'https://api.deezer.com/chart/0/tracks?limit=60': jsonRes({ data }) });

    await call({ matchId: 'm', source: { id: 'chart', type: 'chart' }, questionsCount: 4, mode: 'artist' });

    const unknownRound = sentRounds().find((r) => r.trackId === '1')!;
    expect(unknownRound.correctAnswer).toBe('Unknown');
    expect(unknownRound.options).not.toContain('');
    expect(unknownRound.options).toHaveLength(4);
    // Nas outras rodadas o nome vazio da faixa 1 tambem nao entra como alternativa.
    for (const r of sentRounds().filter((x) => x.trackId !== '1')) {
      expect(r.options).not.toContain('');
      // Correta + 2 outros artistas validos (o nome vazio foi descartado).
      expect(r.options).toHaveLength(3);
    }
  });

  it('remove alternativas duplicadas e a que repete a resposta correta (case-insensitive)', async () => {
    const data: Track[] = [
      makeTrack(1, { title_short: 'Hello' }),
      makeTrack(2, { title_short: 'HELLO' }),
      makeTrack(3, { title_short: 'Hello' }),
      makeTrack(4, { title_short: 'Unica' }),
    ];
    stubFetch({ 'https://api.deezer.com/chart/0/tracks?limit=60': jsonRes({ data }) });

    await call({ matchId: 'm', source: { id: 'chart', type: 'chart' }, questionsCount: 4 });

    for (const r of sentRounds()) {
      expect(new Set(r.options).size).toBe(r.options.length);
      const dupOfCorrect = r.options.filter((o) => o.toLowerCase() === r.correctAnswer.toLowerCase());
      expect(dupOfCorrect).toEqual([r.correctAnswer]);
    }
    const hello = sentRounds().find((r) => r.trackId === '1')!;
    // Somente "Unica" sobra como distrator.
    expect([...hello.options].sort()).toEqual(['Hello', 'Unica']);
  });
});

describe('match-create: ano de lancamento', () => {
  async function yearFor(detail: Routed | undefined): Promise<string> {
    const routes: Record<string, Routed> = {
      'https://api.deezer.com/chart/0/tracks?limit=60': jsonRes({ data: tracks(4) }),
    };
    if (detail !== undefined) {
      for (let i = 1; i <= 4; i++) routes[`https://api.deezer.com/track/${i}`] = detail;
    }
    stubFetch(routes);
    rpc.mockClear();
    await call({ matchId: 'm', source: { id: 'chart', type: 'chart' }, questionsCount: 4 });
    const years = new Set(sentRounds().map((r) => r.releaseYear));
    expect(years.size).toBe(1);
    return [...years][0];
  }

  it('extrai os 4 primeiros digitos de release_date', async () => {
    await expect(yearFor(jsonRes({ release_date: '1987-10-01' }))).resolves.toBe('1987');
  });

  it('detalhe com status nao-ok deixa o ano vazio', async () => {
    await expect(yearFor(jsonRes({}, false))).resolves.toBe('');
  });

  it('release_date ausente ou nao-string deixa o ano vazio', async () => {
    await expect(yearFor(jsonRes({ release_date: 1987 }))).resolves.toBe('');
    await expect(yearFor(jsonRes(null))).resolves.toBe('');
  });

  it('release_date curta demais deixa o ano vazio', async () => {
    await expect(yearFor(jsonRes({ release_date: '199' }))).resolves.toBe('');
  });

  it('release_date nao numerica (NaN) deixa o ano vazio', async () => {
    await expect(yearFor(jsonRes({ release_date: 'abcd-01-01' }))).resolves.toBe('');
  });

  it('ano 0000 e tratado como ausente', async () => {
    await expect(yearFor(jsonRes({ release_date: '0000-00-00' }))).resolves.toBe('');
  });

  it('erro de rede ao buscar o detalhe nao derruba a criacao (ano vazio)', async () => {
    await expect(
      yearFor(() => {
        throw new Error('timeout');
      })
    ).resolves.toBe('');
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});

describe('match-create: generos curados (id em slug)', () => {
  const chart = (id: number) => `https://api.deezer.com/chart/${id}/tracks?limit=100`;
  const search = (q: string) => `https://api.deezer.com/search/playlist?q=${encodeURIComponent(q)}&limit=10`;
  const playlistTracks = (id: number) => `https://api.deezer.com/playlist/${id}/tracks?limit=100`;
  const genre = (id: string, name?: string) => ({ matchId: 'g', source: { id, type: 'genre', ...(name ? { name } : {}) } });

  it('genero oficial com faixas de sobra usa so o chart do genero', async () => {
    const fetchFn = stubFetch({ [chart(152)]: jsonRes({ data: tracks(25) }) });
    const res = await call(genre('rock', 'Rock'));
    expect(await res.json()).toEqual({ ok: true, count: 10 });
    expect(fetchFn).toHaveBeenCalledTimes(1 + 10);
  });

  it('chart curto completa com a maior playlist editorial; consulta que falha conta como vazia', async () => {
    stubFetch({
      [chart(464)]: jsonRes({ data: tracks(5) }),
      [search('heavy metal essentials')]: jsonRes({
        data: [
          { id: 7, nb_tracks: 50 },
          { id: 8, nb_tracks: 10 },
          { id: 9 },
        ],
      }),
      [search('metal classics')]: () => {
        throw new Error('offline');
      },
      [playlistTracks(7)]: jsonRes({ data: tracks(30, 100) }),
    });
    const res = await call(genre('metal', 'Metal'));
    expect(await res.json()).toEqual({ ok: true, count: 10 });
    const ids = sentRounds().map((r) => Number(r.trackId));
    expect(ids.every((id) => id <= 5 || id >= 100)).toBe(true);
  });

  it('chart do genero que falha cai nas playlists; sem nenhuma playlist boa nao ha faixas suficientes', async () => {
    stubFetch({
      [chart(85)]: () => {
        throw new Error('offline');
      },
      [search('Alternative hits')]: jsonRes(null),
      [search('Alternative')]: jsonRes({ data: [{ id: 1, nb_tracks: 5 }] }),
    });
    const res = await call(genre('alternative', 'Alternative'));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'NOT_ENOUGH_TRACKS' });
  });

  it('genero fora da lista usa o nome (ou o id) como busca e playlist sem dados vira lista vazia', async () => {
    stubFetch({
      [search('Zydeco hits')]: jsonRes({ data: [{ id: 3, nb_tracks: 40 }] }),
      [search('Zydeco')]: jsonRes({ data: [{ id: 3, nb_tracks: 40 }] }),
      [playlistTracks(3)]: jsonRes({ data: tracks(12) }),
      [search('semnome hits')]: jsonRes({ data: [{ id: 4, nb_tracks: 40 }] }),
      [search('semnome')]: jsonRes({ data: [] }),
      [playlistTracks(4)]: jsonRes(null),
    });
    expect(await (await call(genre('zydeco', 'Zydeco'))).json()).toEqual({ ok: true, count: 10 });
    rpc.mockClear();
    const empty = await call(genre('semnome'));
    expect(await empty.json()).toEqual({ error: 'NOT_ENOUGH_TRACKS' });
  });
});

describe('match-create: dificuldade, alternativas e modo ano', () => {
  const chartUrl = 'https://api.deezer.com/chart/0/tracks?limit=60';
  const ranked = (n: number) =>
    Array.from({ length: n }, (_, k) => ({ ...makeTrack(k + 1), rank: (k + 1) * 1000 }) as Track & { rank: number });
  const body = (extra: Record<string, unknown>) => ({ matchId: 'd', source: { id: 'chart', type: 'chart' }, ...extra });

  it('facil sorteia entre as faixas mais populares', async () => {
    stubFetch({ [chartUrl]: jsonRes({ data: ranked(30) }) });
    await call(body({ difficulty: 'easy', questionsCount: 10 }));
    expect(sentRounds().every((r) => Number(r.trackId) > 12)).toBe(true);
  });

  it('dificil sorteia entre as menos populares', async () => {
    stubFetch({ [chartUrl]: jsonRes({ data: ranked(30) }) });
    await call(body({ difficulty: 'hard', questionsCount: 10 }));
    expect(sentRounds().every((r) => Number(r.trackId) <= 18)).toBe(true);
  });

  it('sem faixas suficientes para a faixa preferida, mistura tudo; rank ausente conta como zero', async () => {
    stubFetch({ [chartUrl]: jsonRes({ data: tracks(5) }) });
    const res = await call(body({ difficulty: 'easy', questionsCount: 5 }));
    expect(await res.json()).toEqual({ ok: true, count: 5 });
  });

  it.each([
    [3, 3],
    [5, 5],
    [7, 4],
  ])('choices=%i gera %i alternativas', async (choices, expected) => {
    stubFetch({ [chartUrl]: jsonRes({ data: tracks(12) }) });
    await call(body({ choices, questionsCount: 4 }));
    expect(sentRounds().every((r) => r.options.length === expected)).toBe(true);
  });

  it('modo ano: opcoes de ano distintas, com a resposta certa e a quantidade pedida', async () => {
    stubFetch({
      [chartUrl]: jsonRes({ data: tracks(12) }),
      ...Object.fromEntries(
        Array.from({ length: 12 }, (_, k) => [
          `https://api.deezer.com/track/${k + 1}`,
          jsonRes({ release_date: `${1990 + k}-01-01` }),
        ])
      ),
    });
    const res = await call(body({ mode: 'year', questionsCount: 5, choices: 5 }));
    expect(await res.json()).toEqual({ ok: true, count: 5 });
    for (const round of sentRounds()) {
      expect(round.kind).toBe('year');
      expect(round.options).toHaveLength(5);
      expect(new Set(round.options).size).toBe(5);
      expect(round.options).toContain(round.correctAnswer);
      expect(round.releaseYear).toBe(round.correctAnswer);
    }
  });

  it('modo ano completa com anos proximos quando as faixas tem o mesmo ano e usa textos de reserva', async () => {
    const bare = [
      { id: 1, preview: 'p1' },
      { id: 2, preview: 'p2' },
      { id: 3, preview: 'p3' },
      { id: 4, preview: 'p4' },
    ] as Track[];
    stubFetch({ [chartUrl]: jsonRes({ data: bare }) });
    const res = await call(body({ mode: 'year', questionsCount: 4, choices: 5 }));
    expect(await res.json()).toEqual({ ok: true, count: 4 });
    for (const round of sentRounds()) {
      expect(round.options).toHaveLength(5);
      expect(round.options).toContain('2001');
      expect(round.artistName).toBe('Unknown');
      expect(round.coverUrl).toBe('');
    }
  });

  it('modo ano com poucas faixas datadas falha com NOT_ENOUGH_TRACKS', async () => {
    stubFetch({
      [chartUrl]: jsonRes({ data: tracks(6) }),
      'https://api.deezer.com/track/1': jsonRes({}, false),
      'https://api.deezer.com/track/2': jsonRes({}, false),
      'https://api.deezer.com/track/3': jsonRes({}, false),
    });
    const res = await call(body({ mode: 'year', questionsCount: 3 }));
    expect(await res.json()).toEqual({ error: 'NOT_ENOUGH_TRACKS' });
  });
});
