// Testes da Edge Function `music-sync` (Deno) executada em Node via mock de Deno.
type Handler = (req: Request) => Response | Promise<Response>;

interface SyncResult {
  externalName: string;
  artists: string[];
}

const envMap: Record<string, string | undefined> = {};
let handler: Handler;

beforeAll(async () => {
  (globalThis as unknown as { Deno: unknown }).Deno = {
    env: { get: (key: string) => envMap[key] },
    serve: (h: Handler) => {
      handler = h;
    },
  };
  // @ts-expect-error -- Edge Function Deno sem import/export (script, nao modulo TS)
  await import('../../../../supabase/functions/music-sync/index');
});

afterAll(() => {
  delete (globalThis as unknown as { Deno?: unknown }).Deno;
});

beforeEach(() => {
  delete envMap.TIDAL_CLIENT_ID;
  delete envMap.TIDAL_CLIENT_SECRET;
});

type Routed = Response | (() => Response | Promise<Response>);

function body(data: unknown, ok = true): Response {
  return { ok, json: async () => data } as unknown as Response;
}

function html(text: string, ok = true): Response {
  return { ok, text: async () => text } as unknown as Response;
}

/** fetch com rotas exatas por URL; rotas nao previstas falham o teste. */
function stubFetch(routes: Record<string, Routed>) {
  const fn = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = String(input);
    const hit = routes[url];
    if (hit === undefined) throw new Error(`rota nao prevista: ${url}`);
    return typeof hit === 'function' ? hit() : hit;
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

async function sync(payload: unknown): Promise<Response> {
  return handler(new Request('http://edge.test/music-sync', { method: 'POST', body: JSON.stringify(payload) }));
}

async function ok(payload: unknown): Promise<SyncResult> {
  const res = await sync(payload);
  expect(res.status).toBe(200);
  return (await res.json()) as SyncResult;
}

async function failure(payload: unknown): Promise<string> {
  const res = await sync(payload);
  expect(res.status).toBe(400);
  expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
  return ((await res.json()) as { error: string }).error;
}

describe('music-sync: preflight e resposta padrao', () => {
  it('OPTIONS responde "ok" com CORS', async () => {
    const res = await handler(new Request('http://edge.test', { method: 'OPTIONS' }));
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('ok');
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(res.headers.get('Access-Control-Allow-Headers')).toBe(
      'authorization, x-client-info, apikey, content-type'
    );
  });

  it('resposta de sucesso e JSON com CORS', async () => {
    const res = await sync({ platform: 'xyz' });
    expect(res.headers.get('Content-Type')).toBe('application/json');
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  it.each(['spotify', 'deezer', 'tidal', 'youtube', 'plataforma-desconhecida'])(
    'plataforma "%s" sem url devolve o resultado padrao',
    async (platform) => {
      expect(await ok({ platform })).toEqual({ externalName: platform, artists: [] });
    }
  );

  it('plataforma desconhecida mesmo com url devolve o resultado padrao', async () => {
    expect(await ok({ platform: 'napster', url: 'https://x' })).toEqual({ externalName: 'napster', artists: [] });
  });

  it('JSON invalido responde 400 com a mensagem do erro', async () => {
    const res = await handler(new Request('http://edge.test', { method: 'POST', body: '{ruim' }));
    expect(res.status).toBe(400);
    expect(typeof ((await res.json()) as { error: string }).error).toBe('string');
  });

  it('erro nao-Error lancado pelo fetch responde SYNC_ERROR', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue('quebrou'));
    expect(await failure({ platform: 'youtube', url: 'https://youtu.be/x' })).toBe('SYNC_ERROR');
  });
});

describe('music-sync: Spotify', () => {
  const embed = (kind: string, id: string) => `https://open.spotify.com/embed/${kind}/${id}`;

  it('URL invalida lanca INVALID_SPOTIFY_URL', async () => {
    expect(await failure({ platform: 'spotify', url: 'https://open.spotify.com/track/abc' })).toBe(
      'INVALID_SPOTIFY_URL'
    );
  });

  it('extrai titulo, artistas e subtitulos da pagina embed (com User-Agent)', async () => {
    const page = `<html><title>Rock Classics | Spotify Playlist</title>
      "artists":[{"name":"Queen"}] "artists": [ {"name":"ABBA - Topic"} ]
      "subtitle":"Muse" "subtitle" : "queen" "subtitle":"A" "subtitle":"DaftPunkVEVO"`;
    const fetchFn = stubFetch({ [embed('playlist', 'Ab12Cd')]: html(page) });

    const result = await ok({ platform: 'spotify', url: 'https://open.spotify.com/playlist/Ab12Cd?si=xyz' });

    expect(result.externalName).toBe('Rock Classics');
    // artistas primeiro, depois subtitulos; "queen" duplicado, "A" curto e sufixos removidos.
    expect(result.artists).toEqual(['Queen', 'ABBA', 'Muse', 'DaftPunk']);
    expect(fetchFn).toHaveBeenCalledWith(embed('playlist', 'Ab12Cd'), {
      headers: { 'User-Agent': 'Mozilla/5.0 TuneApp/1.0' },
    });
  });

  it('sem <title> usa "Spotify <tipo>" e sem artistas devolve lista vazia', async () => {
    stubFetch({ [embed('album', 'Zz9')]: html('<html>nada</html>') });
    expect(await ok({ platform: 'spotify', url: 'https://open.spotify.com/album/Zz9' })).toEqual({
      externalName: 'Spotify album',
      artists: [],
    });
  });

  it('artist: aceita links de artista e limita a 15 nomes unicos', async () => {
    const subtitles = Array.from({ length: 25 }, (_, i) => `"subtitle":"Artista${i}"`).join(' ');
    stubFetch({ [embed('artist', 'q1')]: html(`<title>X</title>${subtitles}`) });
    const result = await ok({ platform: 'spotify', url: 'spotify.com/artist/q1' });
    expect(result.artists).toHaveLength(15);
    expect(result.artists[0]).toBe('Artista0');
    expect(result.artists[14]).toBe('Artista14');
  });
});

describe('music-sync: Deezer', () => {
  it('playlist: coleta artistas unicos ignorando faixas sem nome', async () => {
    stubFetch({
      'https://api.deezer.com/playlist/123': body({
        title: 'Hits',
        tracks: {
          data: [
            { artist: { name: 'Queen' } },
            { artist: { name: 'Queen' } },
            { artist: {} },
            {},
            { artist: { name: 'Muse - Topic' } },
          ],
        },
      }),
    });
    expect(await ok({ platform: 'deezer', url: 'https://www.deezer.com/br/playlist/123' })).toEqual({
      externalName: 'Hits',
      artists: ['Queen', 'Muse'],
    });
  });

  it('playlist sem titulo/faixas usa nome padrao', async () => {
    stubFetch({ 'https://api.deezer.com/playlist/9': body({ tracks: { data: 'x' } }) });
    expect(await ok({ platform: 'deezer', url: 'playlist/9' })).toEqual({
      externalName: 'Deezer #9',
      artists: [],
    });
  });

  it('playlist com resposta nula usa nome padrao', async () => {
    stubFetch({ 'https://api.deezer.com/playlist/8': body(null) });
    expect(await ok({ platform: 'deezer', url: 'playlist/8' })).toEqual({
      externalName: 'Deezer #8',
      artists: [],
    });
  });

  it('perfil por profile/ID: usa nome do usuario e artistas favoritos', async () => {
    const fetchFn = stubFetch({
      'https://api.deezer.com/user/77': body({ name: 'Ana' }),
      'https://api.deezer.com/user/77/artists?limit=20': body({
        data: [{ name: 'Muse' }, { name: 'Muse' }, {}, { name: 'Coldplay' }],
      }),
    });
    expect(await ok({ platform: 'deezer', url: 'https://www.deezer.com/profile/77' })).toEqual({
      externalName: 'Ana',
      artists: ['Muse', 'Coldplay'],
    });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('perfil por ID numerico puro com respostas sem nome/lista', async () => {
    stubFetch({
      'https://api.deezer.com/user/42': body({}),
      'https://api.deezer.com/user/42/artists?limit=20': body({ data: 'nao-array' }),
    });
    expect(await ok({ platform: 'deezer', url: '42' })).toEqual({ externalName: 'Deezer #42', artists: [] });
  });

  it('perfil com respostas nulas usa os padroes', async () => {
    stubFetch({
      'https://api.deezer.com/user/43': body(null),
      'https://api.deezer.com/user/43/artists?limit=20': body(null),
    });
    expect(await ok({ platform: 'deezer', url: '43' })).toEqual({ externalName: 'Deezer #43', artists: [] });
  });

  it('URL sem playlist/profile/ID lanca INVALID_DEEZER_URL', async () => {
    expect(await failure({ platform: 'deezer', url: 'https://www.deezer.com/artist/abc' })).toBe(
      'INVALID_DEEZER_URL'
    );
  });
});

describe('music-sync: Tidal', () => {
  const PLAYLIST_ID = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
  const url = `https://tidal.com/browse/playlist/${PLAYLIST_ID}`;
  const tokenUrl = 'https://auth.tidal.com/v1/oauth2/token';
  const apiUrl = `https://openapi.tidal.com/v2/playlists/${PLAYLIST_ID}?countryCode=US&include=items.artists`;

  const page = `<meta property="og:title" content="Minha Tidal Mix">
    <meta property="og:description" content="Queen, ABBA • Muse · Coldplay,  ,x">
    "artistName":"Radiohead" "artistName":"queen"`;

  function withSecrets(): void {
    envMap.TIDAL_CLIENT_ID = 'cid';
    envMap.TIDAL_CLIENT_SECRET = 'secret';
  }

  it('com credenciais usa OAuth client_credentials + API v2 e filtra apenas artistas', async () => {
    withSecrets();
    const fetchFn = stubFetch({
      [tokenUrl]: body({ access_token: 'TOK' }),
      [apiUrl]: body({
        data: { attributes: { name: 'Playlist Tidal' } },
        included: [
          { type: 'artists', attributes: { name: 'Queen' } },
          { type: 'tracks', attributes: { name: 'Faixa' } },
          { type: 'artists', attributes: {} },
          { type: 'artists' },
          { type: 'artists', attributes: { name: 'Muse' } },
        ],
      }),
    });

    expect(await ok({ platform: 'tidal', url })).toEqual({
      externalName: 'Playlist Tidal',
      artists: ['Queen', 'Muse'],
    });

    const [tokenCall, apiCall] = fetchFn.mock.calls;
    expect(tokenCall[1]).toEqual({
      method: 'POST',
      headers: {
        Authorization: `Basic ${btoa('cid:secret')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    });
    expect(apiCall[1]).toEqual({
      headers: { Authorization: 'Bearer TOK', Accept: 'application/vnd.api+json' },
    });
  });

  it('API v2 sem nome nem "included" usa "Tidal Playlist" e lista vazia', async () => {
    withSecrets();
    stubFetch({ [tokenUrl]: body({ access_token: 'T' }), [apiUrl]: body({ included: 'x' }) });
    expect(await ok({ platform: 'tidal', url })).toEqual({ externalName: 'Tidal Playlist', artists: [] });
  });

  it('API v2 com payload nulo usa os padroes', async () => {
    withSecrets();
    stubFetch({ [tokenUrl]: body({ access_token: 'T' }), [apiUrl]: body(null) });
    expect(await ok({ platform: 'tidal', url })).toEqual({ externalName: 'Tidal Playlist', artists: [] });
  });

  it('se o token falha, cai para a pagina publica', async () => {
    withSecrets();
    const fetchFn = stubFetch({ [tokenUrl]: body({}, false), [url]: html(page) });
    const result = await ok({ platform: 'tidal', url });
    expect(result.externalName).toBe('Minha Tidal Mix');
    expect(fetchFn).toHaveBeenCalledWith(url, { headers: { 'User-Agent': 'Mozilla/5.0 TuneApp/1.0' } });
  });

  it('se a API falha, cai para a pagina publica', async () => {
    withSecrets();
    stubFetch({ [tokenUrl]: body({ access_token: 'T' }), [apiUrl]: body({}, false), [url]: html(page) });
    expect((await ok({ platform: 'tidal', url })).externalName).toBe('Minha Tidal Mix');
  });

  it('sem credenciais usa a pagina publica: artistName + descricao (separadores , • ·), dedupe e sufixos', async () => {
    stubFetch({ [url]: html(page) });
    expect(await ok({ platform: 'tidal', url })).toEqual({
      externalName: 'Minha Tidal Mix',
      artists: ['Radiohead', 'queen', 'ABBA', 'Muse', 'Coldplay'],
    });
  });

  it('apenas CLIENT_ID (sem SECRET) tambem usa a pagina publica', async () => {
    envMap.TIDAL_CLIENT_ID = 'cid';
    const fetchFn = stubFetch({ [url]: html(page) });
    await ok({ platform: 'tidal', url });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('com credenciais mas URL sem id de playlist usa a pagina publica', async () => {
    withSecrets();
    const plain = 'https://tidal.com/browse/artist/123';
    const fetchFn = stubFetch({ [plain]: html(page) });
    await ok({ platform: 'tidal', url: plain });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('pagina sem metadados usa "Tidal" e lista vazia', async () => {
    stubFetch({ [url]: html('<html></html>') });
    expect(await ok({ platform: 'tidal', url })).toEqual({ externalName: 'Tidal', artists: [] });
  });
});

describe('music-sync: YouTube', () => {
  const link = 'https://music.youtube.com/watch?v=abc';
  const oembed = `https://www.youtube.com/oembed?url=${encodeURIComponent(link)}&format=json`;

  it('oEmbed indisponivel lanca INVALID_YOUTUBE_URL', async () => {
    stubFetch({ [oembed]: body({}, false) });
    expect(await failure({ platform: 'youtube', url: link })).toBe('INVALID_YOUTUBE_URL');
  });

  it('titulo "Artista - Musica": usa o titulo como nome e autor + artista do titulo', async () => {
    stubFetch({ [oembed]: body({ title: 'Queen - Bohemian Rhapsody', author_name: 'Queen Official - Topic' }) });
    expect(await ok({ platform: 'youtube', url: link })).toEqual({
      externalName: 'Queen - Bohemian Rhapsody',
      artists: ['Queen Official', 'Queen'],
    });
  });

  it('titulo sem hifen usa apenas o autor', async () => {
    stubFetch({ [oembed]: body({ title: 'Live set', author_name: 'MuseVEVO' }) });
    expect(await ok({ platform: 'youtube', url: link })).toEqual({
      externalName: 'Live set',
      artists: ['Muse'],
    });
  });

  it('sem titulo usa o autor como nome', async () => {
    stubFetch({ [oembed]: body({ author_name: 'Canal' }) });
    expect(await ok({ platform: 'youtube', url: link })).toEqual({ externalName: 'Canal', artists: ['Canal'] });
  });

  it('sem titulo e sem autor usa "YouTube Music"', async () => {
    stubFetch({ [oembed]: body({}) });
    expect(await ok({ platform: 'youtube', url: link })).toEqual({ externalName: 'YouTube Music', artists: [] });
  });

  it('resposta nula tambem usa "YouTube Music"', async () => {
    stubFetch({ [oembed]: body(null) });
    expect(await ok({ platform: 'youtube', url: link })).toEqual({ externalName: 'YouTube Music', artists: [] });
  });
});
