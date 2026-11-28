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

async function fetchTracksForSource(source: { id: string; type: string }): Promise<DeezerTrack[]> {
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

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { matchId, source, questionsCount = 10, mode = 'classic', limitMs = 10000 } = await req.json();
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const admin = createClient(supabaseUrl, serviceKey);

    const rawTracks = await fetchTracksForSource(source);
    const tracks = shuffle(rawTracks);
    if (tracks.length < 4) {
      throw new Error('NOT_ENOUGH_TRACKS');
    }

    const chosen = tracks.slice(0, Math.min(questionsCount, tracks.length));
    const kind = mode === 'artist' ? 'artist' : 'title';

    const rounds = await Promise.all(
      chosen.map(async (track) => {
        const correctAnswer =
          kind === 'artist' ? (track.artist?.name ?? 'Unknown') : (track.title_short ?? track.title);
        const pool = tracks
          .map((t) => (kind === 'artist' ? (t.artist?.name ?? '') : (t.title_short ?? t.title)))
          .filter((val) => val && val.toLowerCase() !== correctAnswer.toLowerCase());
        const distractors = Array.from(new Set(shuffle(pool))).slice(0, 3);
        const options = shuffle([correctAnswer, ...distractors]);

        let releaseYear: number | null = null;
        try {
          const detailRes = await fetch(`https://api.deezer.com/track/${track.id}`);
          if (detailRes.ok) {
            const detail = await detailRes.json();
            if (typeof detail?.release_date === 'string' && detail.release_date.length >= 4) {
              const yr = Number(detail.release_date.slice(0, 4));
              if (!Number.isNaN(yr)) releaseYear = yr;
            }
          }
        } catch {
          // Ano opcional.
        }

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
