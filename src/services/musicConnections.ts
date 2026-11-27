import { supabase } from '../lib/supabase';
import { Source } from '../types/game';
import { MusicPlatformId, MusicTaste, PlatformConnection } from '../types/online';
import { getGenres, searchCatalog } from './music';

function cleanArtistName(raw: string): string {
  return raw
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/VEVO$/i, '')
    .replace(/\s*\(Official.*\)$/i, '')
    .trim();
}

function mergeSources(existing: Source[], incoming: Source[], limit: number): Source[] {
  const seen = new Set<string>();
  const out: Source[] = [];
  for (const item of [...incoming, ...existing]) {
    const key = `${item.type}:${item.id}`;
    if (!item.id || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

/** Resolve nomes de artistas vindos de qualquer plataforma para objetos `Source` tocaveis no jogo. */
async function resolveArtistNamesToCatalog(names: string[]): Promise<Source[]> {
  const unique = Array.from(new Set(names.map(cleanArtistName).filter((n) => n.length >= 2))).slice(0, 12);
  const resolved = await Promise.all(
    unique.map(async (name) => {
      try {
        const found = await searchCatalog(name, false);
        return found.find((item) => item.type === 'artist') ?? null;
      } catch {
        return null;
      }
    })
  );
  return resolved.filter((x): x is Source => x !== null);
}

/** Resolve nomes de generos (ex.: rock, pop, hip hop) para generos disponiveis no catalogo. */
async function resolveGenreNames(rawGenres: string[]): Promise<Source[]> {
  if (rawGenres.length === 0) return [];
  try {
    const catalogGenres = await getGenres();
    const matched: Source[] = [];
    for (const g of catalogGenres) {
      const gLow = g.name.toLowerCase();
      if (rawGenres.some((rg) => rg.toLowerCase().includes(gLow) || gLow.includes(rg.toLowerCase()))) {
        matched.push(g);
      }
    }
    return matched.slice(0, 8);
  } catch {
    return [];
  }
}

/* --------------------- OAuth direto (Spotify e YouTube) ------------------ */
export async function startPlatformOAuth(platform: 'spotify' | 'youtube'): Promise<void> {
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED');
  const provider = platform === 'spotify' ? 'spotify' : 'google';
  const scopes =
    platform === 'spotify'
      ? 'user-read-email user-top-read user-follow-read playlist-read-private'
      : 'email profile https://www.googleapis.com/auth/youtube.readonly';

  localStorage.setItem('tuneapp.pending_music_oauth', platform);

  // Tenta vincular a conta atual (linkIdentity); se nao suportado ou anonimo, faz signInWithOAuth.
  const { data: sessionData } = await supabase.auth.getSession();
  if (sessionData.session?.user && typeof supabase.auth.linkIdentity === 'function') {
    const { error } = await supabase.auth.linkIdentity({
      provider,
      options: { scopes, redirectTo: window.location.origin },
    });
    if (!error) return;
  }

  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { scopes, redirectTo: window.location.origin },
  });
  if (error) throw new Error(error.message);
}

export async function syncSpotifyWithToken(accessToken: string, currentTaste: MusicTaste): Promise<MusicTaste> {
  const [topRes, followRes, meRes] = await Promise.all([
    fetch('https://api.spotify.com/v1/me/top/artists?limit=15&time_range=medium_term', {
      headers: { Authorization: `Bearer ${accessToken}` },
    }),
    fetch('https://api.spotify.com/v1/me/following?type=artist&limit=10', {
      headers: { Authorization: `Bearer ${accessToken}` },
    }),
    fetch('https://api.spotify.com/v1/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    }),
  ]);

  if (!topRes.ok) throw new Error('SPOTIFY_TOKEN_EXPIRED');

  const topJson = (await topRes.json()) as { items?: { name: string; genres?: string[] }[] };
  const followJson = followRes.ok
    ? ((await followRes.json()) as { artists?: { items?: { name: string; genres?: string[] }[] } })
    : {};
  const meJson = meRes.ok ? ((await meRes.json()) as { display_name?: string }) : {};

  const items = [...(topJson.items ?? []), ...(followJson.artists?.items ?? [])];
  const artistNames = items.map((i) => i.name);
  const genreNames = items.flatMap((i) => i.genres ?? []);

  const [artists, genres] = await Promise.all([
    resolveArtistNamesToCatalog(artistNames),
    resolveGenreNames(genreNames),
  ]);

  const connection: PlatformConnection = {
    platform: 'spotify',
    method: 'oauth',
    externalName: meJson.display_name ?? 'Spotify',
    artistsImported: artists.length,
    syncedAt: new Date().toISOString(),
  };

  return {
    ...currentTaste,
    favoriteArtists: mergeSources(currentTaste.favoriteArtists, artists, 24),
    favoriteGenres: mergeSources(currentTaste.favoriteGenres, genres, 16),
    connectedPlatforms: {
      ...currentTaste.connectedPlatforms,
      spotify: connection,
    },
  };
}

export async function syncYouTubeWithToken(accessToken: string, currentTaste: MusicTaste): Promise<MusicTaste> {
  const [likedRes, subsRes] = await Promise.all([
    fetch(
      'https://www.googleapis.com/youtube/v3/videos?part=snippet&myRating=like&videoCategoryId=10&maxResults=25',
      { headers: { Authorization: `Bearer ${accessToken}` } }
    ),
    fetch('https://www.googleapis.com/youtube/v3/subscriptions?part=snippet&mine=true&maxResults=25', {
      headers: { Authorization: `Bearer ${accessToken}` },
    }),
  ]);

  if (!likedRes.ok && !subsRes.ok) throw new Error('YOUTUBE_TOKEN_EXPIRED');

  const likedJson = likedRes.ok
    ? ((await likedRes.json()) as { items?: { snippet?: { channelTitle?: string; title?: string } }[] })
    : {};
  const subsJson = subsRes.ok
    ? ((await subsRes.json()) as { items?: { snippet?: { title?: string } }[] })
    : {};

  const rawNames: string[] = [];
  for (const v of likedJson.items ?? []) {
    if (v.snippet?.channelTitle) rawNames.push(v.snippet.channelTitle);
    if (v.snippet?.title?.includes('-')) rawNames.push(v.snippet.title.split('-')[0]);
  }
  for (const s of subsJson.items ?? []) {
    if (s.snippet?.title) rawNames.push(s.snippet.title);
  }

  const artists = await resolveArtistNamesToCatalog(rawNames);
  const connection: PlatformConnection = {
    platform: 'youtube',
    method: 'oauth',
    externalName: 'YouTube Music',
    artistsImported: artists.length,
    syncedAt: new Date().toISOString(),
  };

  return {
    ...currentTaste,
    favoriteArtists: mergeSources(currentTaste.favoriteArtists, artists, 24),
    connectedPlatforms: {
      ...currentTaste.connectedPlatforms,
      youtube: connection,
    },
  };
}

/* ---------- Importacao por Link/Perfil Publico (Deezer/Tidal/etc) -------- */
async function syncDeezerDirectClient(input: string): Promise<{ externalName: string; artists: Source[] }> {
  const trimmed = input.trim();
  const playlistMatch = trimmed.match(/playlist\/(\d+)/);
  const profileMatch = trimmed.match(/profile\/(\d+)|^(\d+)$/);

  if (playlistMatch) {
    const id = playlistMatch[1];
    const res = await fetch(`/api/deezer/playlist/${id}`);
    if (!res.ok) throw new Error('INVALID_DEEZER_LINK');
    const data = (await res.json()) as {
      title?: string;
      tracks?: { data?: { artist?: { id?: number; name?: string; picture_medium?: string } }[] };
    };
    const seen = new Set<number>();
    const artists: Source[] = [];
    for (const tr of data.tracks?.data ?? []) {
      const a = tr.artist;
      if (a?.id && a.name && !seen.has(a.id)) {
        seen.add(a.id);
        artists.push({ id: String(a.id), type: 'artist', name: a.name, image: a.picture_medium });
      }
      if (artists.length >= 14) break;
    }
    return { externalName: data.title ?? `Playlist #${id}`, artists };
  }

  if (profileMatch) {
    const id = profileMatch[1] ?? profileMatch[2];
    const [uRes, aRes] = await Promise.all([
      fetch(`/api/deezer/user/${id}`),
      fetch(`/api/deezer/user/${id}/artists?limit=16`),
    ]);
    if (!aRes.ok) throw new Error('INVALID_DEEZER_LINK');
    const uJson = uRes.ok ? ((await uRes.json()) as { name?: string }) : {};
    const aJson = (await aRes.json()) as {
      data?: { id: number; name: string; picture_medium?: string }[];
    };
    const artists: Source[] = (aJson.data ?? []).map((a) => ({
      id: String(a.id),
      type: 'artist',
      name: a.name,
      image: a.picture_medium,
    }));
    return { externalName: uJson.name ?? `Deezer #${id}`, artists };
  }

  throw new Error('INVALID_DEEZER_LINK');
}

export async function syncPlatformByPublicLink(
  platform: MusicPlatformId,
  urlOrId: string,
  currentTaste: MusicTaste
): Promise<MusicTaste> {
  const cleanUrl = urlOrId.trim();
  if (!cleanUrl) throw new Error('EMPTY_LINK');

  let externalName: string = platform;
  let importedArtists: Source[] = [];

  if (platform === 'deezer') {
    try {
      const direct = await syncDeezerDirectClient(cleanUrl);
      externalName = direct.externalName;
      importedArtists = direct.artists;
    } catch {
      if (!supabase) throw new Error('INVALID_DEEZER_LINK');
      const { data, error } = await supabase.functions.invoke('music-sync', {
        body: { platform: 'deezer', url: cleanUrl },
      });
      if (error || !data?.artists) throw new Error('INVALID_DEEZER_LINK');
      externalName = String(data.externalName ?? 'Deezer');
      importedArtists = await resolveArtistNamesToCatalog(data.artists as string[]);
    }
  } else {
    if (supabase) {
      const { data, error } = await supabase.functions.invoke('music-sync', {
        body: { platform, url: cleanUrl },
      });
      if (!error && Array.isArray(data?.artists) && data.artists.length > 0) {
        externalName = String(data.externalName ?? platform);
        importedArtists = await resolveArtistNamesToCatalog(data.artists as string[]);
      }
    }

    // Fallback cliente para oEmbed publico do YouTube / Spotify caso a Edge Function ainda nao tenha sido publicada
    if (importedArtists.length === 0 && platform === 'youtube') {
      const res = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(cleanUrl)}&format=json`);
      if (res.ok) {
        const json = (await res.json()) as { title?: string; author_name?: string };
        externalName = json.title ?? 'YouTube Music';
        const guess = json.title?.includes('-') ? json.title.split('-')[0] : json.author_name ?? '';
        importedArtists = await resolveArtistNamesToCatalog([guess, json.author_name ?? '']);
      }
    }

    if (importedArtists.length === 0 && platform === 'spotify') {
      const res = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(cleanUrl)}`);
      if (res.ok) {
        const json = (await res.json()) as { title?: string };
        externalName = json.title ?? 'Spotify';
        importedArtists = await resolveArtistNamesToCatalog([json.title ?? '']);
      }
    }

    // Se o usuario digitou um nome/artista do Tidal/Spotify diretamente ou o link nao retornou itens, tenta busca direta
    if (importedArtists.length === 0 && !cleanUrl.startsWith('http')) {
      importedArtists = await resolveArtistNamesToCatalog(cleanUrl.split(',').map((s) => s.trim()));
      externalName = cleanUrl.slice(0, 28);
    }

    if (importedArtists.length === 0) {
      throw new Error('NO_ARTISTS_FOUND_IN_LINK');
    }
  }

  const connection: PlatformConnection = {
    platform,
    method: 'public_link',
    externalName,
    externalUrl: cleanUrl,
    artistsImported: importedArtists.length,
    syncedAt: new Date().toISOString(),
  };

  return {
    ...currentTaste,
    favoriteArtists: mergeSources(currentTaste.favoriteArtists, importedArtists, 24),
    connectedPlatforms: {
      ...currentTaste.connectedPlatforms,
      [platform]: connection,
    },
  };
}
