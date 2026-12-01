// Supabase Edge Function: match-create
// Sorteia faixas da Deezer no servidor para a fonte vencedora da votacao e grava
// as opcoes em public.match_rounds_public e o gabarito em public.match_rounds_secret.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve: (handler: (req: Request) => Response | Promise<Response>) => void;
};

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface DeezerTrack {
  id: number;
  title: string;
  title_short?: string;
  preview?: string;
  rank?: number;
  artist?: { id: number; name: string };
  album?: { id: number; title: string; cover_medium?: string };
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Generos curados (id em slug): gênero oficial do Deezer e/ou playlists editoriais. Nunca busca por texto. */
const GENRE_STRATEGY: Record<string, { deezerId?: number; queries?: string[] }> = {
  rock: { deezerId: 152 },
  metal: { deezerId: 464, queries: ['heavy metal essentials', 'metal classics'] },
  punk: { queries: ['punk rock classics', 'punk essentials'] },
  emo: { queries: ['emo rock hits', 'emo essentials'] },
  grunge: { queries: ['90s grunge hits', 'grunge essentials'] },
  'indie-rock': { queries: ['indie rock essentials', 'indie rock hits'] },
  alternative: { deezerId: 85 },
  pop: { deezerId: 132 },
  'dance-pop': { queries: ['dance pop hits', 'dance pop essentials'] },
  'k-pop': { queries: ['k-pop hits', 'top k-pop'] },
  synthpop: { queries: ['synthpop hits', '80s synthpop'] },
  'hip-hop': { queries: ['hip hop hits', 'hip hop classics'] },
  rap: { deezerId: 116 },
  trap: { queries: ['trap hits', 'trap essentials'] },
  electronic: { deezerId: 106 },
  house: { queries: ['house music hits', 'house essentials'] },
  techno: { queries: ['techno classics', 'techno essentials'] },
  'drum-and-bass': { queries: ['drum and bass hits', 'dnb classics'] },
  brasil: { deezerId: 75, queries: ['top brasil', 'sucessos brasil'] },
  mpb: { queries: ['mpb essenciais', 'clássicos mpb'] },
  sertanejo: { queries: ['top sertanejo', 'sertanejo hits'] },
  funk: { queries: ['funk brasil hits', 'top funk'] },
  pagode: { queries: ['pagode hits', 'samba e pagode'] },
  'bossa-nova': { queries: ['bossa nova classics', 'bossa nova'] },
  forro: { queries: ['forró hits', 'clássicos do forró'] },
  jazz: { deezerId: 129 },
  rnb: { deezerId: 165 },
  latin: { deezerId: 197 },
  country: { deezerId: 84 },
  reggae: { deezerId: 144 },
};

const MIN_GENRE_TRACKS = 20;

const withPreview = (list: unknown): DeezerTrack[] =>
  ((list ?? []) as DeezerTrack[]).filter((t) => Boolean(t.preview));

async function fetchJson(url: string): Promise<{ data?: unknown } | null> {
  const res = await fetch(url);
  return (await res.json()) as { data?: unknown } | null;
}

/** Genero com id em slug: top do genero oficial e, se faltar faixa, playlists editoriais do tema. */
async function fetchCuratedGenre(source: { id: string; name?: string }): Promise<DeezerTrack[]> {
  const strategy = GENRE_STRATEGY[source.id];
  let tracks: DeezerTrack[] = [];
  if (strategy?.deezerId) {
    try {
      tracks = withPreview((await fetchJson(`https://api.deezer.com/chart/${strategy.deezerId}/tracks?limit=100`))?.data);
    } catch {
      tracks = [];
    }
  }
  if (tracks.length >= MIN_GENRE_TRACKS) return tracks;

  const queries = strategy?.queries ?? [`${source.name ?? source.id} hits`, source.name ?? source.id];
  const lists = await Promise.all(
    queries.map((q) =>
      fetchJson(`https://api.deezer.com/search/playlist?q=${encodeURIComponent(q)}&limit=10`)
        .then((j) => ((j?.data ?? []) as { id: number; nb_tracks?: number }[]).filter((p) => (p.nb_tracks ?? 0) >= 30))
        .catch(() => [] as { id: number; nb_tracks?: number }[])
    )
  );
  const playlists = Array.from(new Map(lists.flat().map((p) => [p.id, p])).values());
  playlists.sort((a, b) => (b.nb_tracks ?? 0) - (a.nb_tracks ?? 0));
  const pick = shuffle(playlists.slice(0, 3))[0];
  if (!pick) return tracks;
  const fromPlaylist = withPreview((await fetchJson(`https://api.deezer.com/playlist/${pick.id}/tracks?limit=100`))?.data);
  return Array.from(new Map([...tracks, ...fromPlaylist].map((t) => [t.id, t])).values());
}

async function fetchTracksForSource(source: { id: string; type: string; name?: string }): Promise<DeezerTrack[]> {
  let url = 'https://api.deezer.com/chart/0/tracks?limit=60';
  if (source.type === 'artist') {
    const topRes = await fetch(`https://api.deezer.com/artist/${source.id}/top?limit=50`);
    const topJson = await topRes.json();
    const top = ((topJson?.data ?? []) as DeezerTrack[]).filter((t) => Boolean(t.preview));
    const names = new Set(top.map((t) => (t.artist?.name ?? '').toLowerCase()).filter(Boolean));
    if (names.size >= 4) return top;
    try {
      const relatedRes = await fetch(`https://api.deezer.com/artist/${source.id}/related?limit=6`);
      const relatedJson = await relatedRes.json();
      const related = ((relatedJson?.data ?? []) as { id: number }[]).slice(0, 6);
      const lists = await Promise.all(
        related.map((artist) =>
          fetch(`https://api.deezer.com/artist/${artist.id}/top?limit=15`)
            .then((r) => r.json())
            .then((j) => ((j?.data ?? []) as DeezerTrack[]).filter((t) => Boolean(t.preview)))
            .catch(() => [] as DeezerTrack[])
        )
      );
      return [...top, ...lists.flat()];
    } catch {
      return top;
    }
  } else if (source.type === 'playlist') {
    url = `https://api.deezer.com/playlist/${source.id}/tracks?limit=60`;
  } else if (source.type === 'genre') {
    if (!/^\d+$/.test(source.id)) return fetchCuratedGenre(source);
    const artistsRes = await fetch(`https://api.deezer.com/genre/${source.id}/artists`);
    const artistsJson = await artistsRes.json();
    const artists = shuffle((artistsJson?.data ?? []) as { id: number }[]).slice(0, 6);
    const lists = await Promise.all(
      artists.map((a) =>
        fetch(`https://api.deezer.com/artist/${a.id}/top?limit=10`)
          .then((r) => r.json())
          .then((j) => (j?.data ?? []) as DeezerTrack[])
      )
    );
    return lists.flat().filter((t) => Boolean(t.preview));
  }

  const res = await fetch(url);
  const json = await res.json();
  return ((json?.data ?? []) as DeezerTrack[]).filter((t) => Boolean(t.preview));
}

/** Facil prioriza as faixas mais populares, dificil as menos populares; medio mistura tudo. */
function orderByDifficulty(tracks: DeezerTrack[], difficulty: string, needed: number): DeezerTrack[] {
  if (difficulty !== 'easy' && difficulty !== 'hard') return shuffle(tracks);
  const sorted = [...tracks].sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0));
  const preferredSize = Math.ceil(sorted.length * 0.6);
  if (preferredSize < needed) return shuffle(tracks);
  const preferred = difficulty === 'easy' ? sorted.slice(0, preferredSize) : sorted.slice(-preferredSize);
  const rest = sorted.filter((t) => !preferred.includes(t));
  return [...shuffle(preferred), ...shuffle(rest)];
}

async function fetchReleaseYear(trackId: number): Promise<number | null> {
  try {
    const detailRes = await fetch(`https://api.deezer.com/track/${trackId}`);
    if (detailRes.ok) {
      const detail = await detailRes.json();
      if (typeof detail?.release_date === 'string' && detail.release_date.length >= 4) {
        const yr = Number(detail.release_date.slice(0, 4));
        if (!Number.isNaN(yr) && yr > 0) return yr;
      }
    }
  } catch {
    // Ano opcional.
  }
  return null;
}

function yearOptions(correct: number, others: number[], choices: number): string[] {
  const options = [String(correct)];
  for (const year of others) {
    if (options.length === choices) break;
    if (!options.includes(String(year))) options.push(String(year));
  }
  for (const delta of [1, -1, 2, -2, 5, -5, 10, -10]) {
    if (options.length === choices) break;
    const value = String(correct + delta);
    if (!options.includes(value)) options.push(value);
  }
  return shuffle(options);
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const {
      matchId,
      source,
      questionsCount = 10,
      mode = 'classic',
      limitMs = 10000,
      difficulty = 'medium',
      choices = 4,
    } = await req.json();
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const admin = createClient(supabaseUrl, serviceKey);
    const optionCount = choices === 3 || choices === 5 ? choices : 4;

    const rawTracks = await fetchTracksForSource(source);
    const tracks = orderByDifficulty(rawTracks, difficulty, questionsCount);
    if (tracks.length < 4) {
      throw new Error('NOT_ENOUGH_TRACKS');
    }

    let rounds;
    if (mode === 'year') {
      const wanted = Math.min(questionsCount, tracks.length);
      const candidates = tracks.slice(0, Math.min(tracks.length, wanted * 2));
      const dated = (await Promise.all(candidates.map(async (track) => ({ track, year: await fetchReleaseYear(track.id) }))))
        .filter((entry): entry is { track: DeezerTrack; year: number } => entry.year !== null)
        .slice(0, wanted);
      if (dated.length < 4) {
        throw new Error('NOT_ENOUGH_TRACKS');
      }
      rounds = dated.map(({ track, year }) => ({
        trackId: String(track.id),
        previewUrl: track.preview!,
        coverUrl: track.album?.cover_medium ?? '',
        kind: 'year',
        options: yearOptions(
          year,
          dated.map((entry) => entry.year),
          optionCount
        ),
        limitMs,
        correctAnswer: String(year),
        title: track.title_short ?? track.title,
        artistName: track.artist?.name ?? 'Unknown',
        albumTitle: track.album?.title ?? '',
        releaseYear: String(year),
      }));
    } else {
      const chosen = tracks.slice(0, Math.min(questionsCount, tracks.length));
      const kind = mode === 'artist' ? 'artist' : 'title';

      rounds = await Promise.all(
        chosen.map(async (track) => {
          const correctAnswer =
            kind === 'artist' ? (track.artist?.name ?? 'Unknown') : (track.title_short ?? track.title);
          const pool = tracks
            .map((t) => (kind === 'artist' ? (t.artist?.name ?? '') : (t.title_short ?? t.title)))
            .filter((val) => val && val.toLowerCase() !== correctAnswer.toLowerCase());
          const distractors = Array.from(new Set(shuffle(pool))).slice(0, optionCount - 1);
          const options = shuffle([correctAnswer, ...distractors]);

          const releaseYear = await fetchReleaseYear(track.id);

          return {
            trackId: String(track.id),
            previewUrl: track.preview!,
            coverUrl: track.album?.cover_medium ?? '',
            kind,
            options,
            limitMs,
            correctAnswer,
            title: track.title_short ?? track.title,
            artistName: track.artist?.name ?? 'Unknown',
            albumTitle: track.album?.title ?? '',
            releaseYear: releaseYear ? String(releaseYear) : '',
          };
        })
      );
    }

    const { error } = await admin.rpc('seed_match_rounds', {
      p_match_id: matchId,
      p_selected_source: source,
      p_rounds: rounds,
    });
    if (error) throw new Error(error.message);

    return new Response(JSON.stringify({ ok: true, count: rounds.length }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'MATCH_CREATE_FAILED' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
