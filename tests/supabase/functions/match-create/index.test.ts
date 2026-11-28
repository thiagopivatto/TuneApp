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
