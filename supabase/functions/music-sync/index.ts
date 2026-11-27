// Supabase Edge Function: music-sync
// Extrai nomes de artistas/generos a partir de tokens OAuth ou links publicos
// (Spotify, YouTube Music, Deezer e Tidal) sem problemas de CORS no navegador.

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve: (handler: (req: Request) => Response | Promise<Response>) => void;
};

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface SyncRequest {
  platform: 'spotify' | 'youtube' | 'deezer' | 'tidal';
  url?: string;
  accessToken?: string;
}

function uniqueStrings(items: string[], max = 16): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const clean = raw.replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').trim();
    const key = clean.toLowerCase();
    if (clean.length < 2 || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= max) break;
  }
  return out;
}

async function extractFromSpotifyLink(url: string): Promise<{ externalName: string; artists: string[] }> {
  const match = url.match(/spotify\.com\/(playlist|artist|album)\/([a-zA-Z0-9]+)/);
  if (!match) throw new Error('INVALID_SPOTIFY_URL');
  const [, kind, id] = match;
  const embedRes = await fetch(`https://open.spotify.com/embed/${kind}/${id}`, {
    headers: { 'User-Agent': 'Mozilla/5.0 TuneApp/1.0' },
  });
  const html = await embedRes.text();
  const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
  const externalName = titleMatch ? titleMatch[1].replace(/ \| Spotify.*$/i, '').trim() : `Spotify ${kind}`;

  const subtitleMatches = Array.from(html.matchAll(/"subtitle"\s*:\s*"([^"]+)"/g)).map((m) => m[1]);
  const artistMatches = Array.from(html.matchAll(/"artists"\s*:\s*\[\s*\{\s*"name"\s*:\s*"([^"]+)"/g)).map(
    (m) => m[1]
  );

  return {
    externalName,
    artists: uniqueStrings([...artistMatches, ...subtitleMatches], 15),
  };
}

async function extractFromDeezer(url: string): Promise<{ externalName: string; artists: string[] }> {
  const profileMatch = url.match(/profile\/(\d+)|^(\d+)$/);
  const playlistMatch = url.match(/playlist\/(\d+)/);

  if (playlistMatch) {
    const id = playlistMatch[1];
    const res = await fetch(`https://api.deezer.com/playlist/${id}`);
    const data = await res.json();
    const tracks = Array.isArray(data?.tracks?.data) ? data.tracks.data : [];
    const names = tracks.map((t: { artist?: { name?: string } }) => t.artist?.name ?? '').filter(Boolean);
    return { externalName: String(data?.title ?? `Deezer #${id}`), artists: uniqueStrings(names, 16) };
  }

  if (profileMatch) {
    const id = profileMatch[1] ?? profileMatch[2];
    const [userRes, artRes] = await Promise.all([
      fetch(`https://api.deezer.com/user/${id}`),
      fetch(`https://api.deezer.com/user/${id}/artists?limit=20`),
    ]);
    const user = await userRes.json();
    const art = await artRes.json();
    const names = Array.isArray(art?.data) ? art.data.map((a: { name?: string }) => a.name ?? '') : [];
    return { externalName: String(user?.name ?? `Deezer #${id}`), artists: uniqueStrings(names, 16) };
  }

  throw new Error('INVALID_DEEZER_URL');
}

async function extractFromTidal(url: string): Promise<{ externalName: string; artists: string[] }> {
  const playlistMatch = url.match(/playlist\/([a-f0-9-]{20,})/i);
  const clientId = Deno.env.get('TIDAL_CLIENT_ID');
  const clientSecret = Deno.env.get('TIDAL_CLIENT_SECRET');

  if (playlistMatch && clientId && clientSecret) {
    const tokenRes = await fetch('https://auth.tidal.com/v1/oauth2/token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    });
    if (tokenRes.ok) {
      const tokenJson = await tokenRes.json();
      const apiRes = await fetch(
        `https://openapi.tidal.com/v2/playlists/${playlistMatch[1]}?countryCode=US&include=items.artists`,
        {
          headers: {
            Authorization: `Bearer ${tokenJson.access_token}`,
            Accept: 'application/vnd.api+json',
          },
        }
      );
      if (apiRes.ok) {
        const payload = await apiRes.json();
        const included = Array.isArray(payload?.included) ? payload.included : [];
        const names = included
          .filter((i: { type?: string }) => i.type === 'artists')
          .map((i: { attributes?: { name?: string } }) => i.attributes?.name ?? '');
        return {
          externalName: String(payload?.data?.attributes?.name ?? 'Tidal Playlist'),
          artists: uniqueStrings(names, 16),
        };
      }
    }
  }

  // Fallback para pagina publica / oEmbed do Tidal sem precisar de chaves dev
  const pageRes = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 TuneApp/1.0' } });
  const html = await pageRes.text();
  const ogTitle = html.match(/property="og:title"\s+content="([^"]+)"/i)?.[1] ?? 'Tidal';
  const ogDesc = html.match(/property="og:description"\s+content="([^"]+)"/i)?.[1] ?? '';
  const artistNames = Array.from(html.matchAll(/"artistName"\s*:\s*"([^"]+)"/g)).map((m) => m[1]);
  const splitDesc = ogDesc.split(/[,•·]/).map((s) => s.trim());

  return {
    externalName: ogTitle,
    artists: uniqueStrings([...artistNames, ...splitDesc], 15),
  };
}

async function extractFromYouTubeLink(url: string): Promise<{ externalName: string; artists: string[] }> {
  const oembedRes = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`);
  if (!oembedRes.ok) throw new Error('INVALID_YOUTUBE_URL');
  const data = await oembedRes.json();
  const author = String(data?.author_name ?? '');
  const title = String(data?.title ?? '');
  const titleArtist = title.includes('-') ? title.split('-')[0].trim() : '';
  return {
    externalName: title || author || 'YouTube Music',
    artists: uniqueStrings([author, titleArtist], 8),
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const body = (await req.json()) as SyncRequest;
    let result: { externalName: string; artists: string[]; genres?: string[] } = {
      externalName: body.platform,
      artists: [],
    };

    if (body.platform === 'spotify' && body.url) {
      result = await extractFromSpotifyLink(body.url);
    } else if (body.platform === 'deezer' && body.url) {
      result = await extractFromDeezer(body.url);
    } else if (body.platform === 'tidal' && body.url) {
      result = await extractFromTidal(body.url);
    } else if (body.platform === 'youtube' && body.url) {
      result = await extractFromYouTubeLink(body.url);
    }

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'SYNC_ERROR' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
