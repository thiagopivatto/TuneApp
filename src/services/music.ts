import { Difficulty, GameMode, GameSettings, Question, Source, Track, TrackDetails } from '../types/game';
import type { MusicTaste } from '../types/online';
import { countLetters, normalizeText } from '../game/text';
import { countryEnglish } from '../data/countries';
import { originQueries } from '../data/origins';
import { genreStrategy } from './genres';

const DEEZER_PROXY_BASE = '/api/deezer';
const CACHE_TTL_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 12000;
const MAX_SPARES = 3;

interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

const responseCache = new Map<string, CacheEntry<unknown>>();

export function shuffleArray<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

async function fetchDeezer<T>(endpoint: string): Promise<T> {
  const cached = responseCache.get(endpoint);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data as T;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${DEEZER_PROXY_BASE}${endpoint}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    if (data?.error) {
      throw new Error(data.error.message || 'Deezer API error');
    }

    responseCache.set(endpoint, { data, timestamp: Date.now() });
    return data as T;
  } finally {
    clearTimeout(timeoutId);
  }
}

interface DeezerArtist {
  id: number;
  name: string;
  picture_medium?: string;
  nb_fan?: number;
}

interface DeezerPlaylist {
  id: number;
  title: string;
  picture_medium?: string;
  nb_tracks?: number;
}

interface DeezerGenre {
  id: number;
  name: string;
  picture_medium?: string;
}

interface DeezerTrack {
  id: number;
  title: string;
  title_short?: string;
  preview?: string;
  rank?: number;
  artist?: { id: number; name: string };
  album?: { id: number; title: string; cover_medium?: string; cover_big?: string; release_date?: string };
}

interface DeezerListResponse<T> {
  data?: T[];
}

const NOISE_WORDS =
  'remaster|remastered|version|live|mono|stereo|edit|mix|deluxe|bonus|acoustic|ao vivo|radio|single';

/** Remove sufixos como "(Remastered 2011)", "- Live" e "(feat. X)" para titulos mais limpos. */
export function cleanTitle(raw: string): string {
  const cleaned = raw
    .replace(/\s*[([]\s*(?:feat|ft|with|featuring)\b[^)\]]*[)\]]/gi, '')
    .replace(new RegExp(`\\s*[(\\[][^)\\]]*(?:${NOISE_WORDS})[^)\\]]*[)\\]]`, 'gi'), '')
    .replace(new RegExp(`\\s+-\\s+.*(?:${NOISE_WORDS}).*$`, 'i'), '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned || raw.trim();
}

function mapTrack(raw: DeezerTrack): Track | null {
  if (!raw?.id || !raw.title || !raw.preview || !raw.artist || !raw.album) {
    return null;
  }

  const release = raw.album.release_date;
  const parsedYear = release ? Number(release.slice(0, 4)) : NaN;
  const year = Number.isFinite(parsedYear) && parsedYear >= 1900 && parsedYear <= 2100 ? parsedYear : undefined;

  return {
    id: String(raw.id),
    title: cleanTitle(raw.title_short || raw.title),
    preview: raw.preview,
    artist: {
      id: String(raw.artist.id),
      name: raw.artist.name,
    },
    album: {
      id: String(raw.album.id),
      title: raw.album.title,
      cover: raw.album.cover_big || raw.album.cover_medium || '',
    },
    rank: raw.rank || 0,
    ...(year ? { year } : {}),
  };
}

function deduplicateTracks(tracks: Track[]): Track[] {
  const seenIds = new Set<string>();
  const seenTitles = new Set<string>();
  const unique: Track[] = [];

  for (const track of tracks) {
    const key = normalizeText(track.title);
    if (!key || seenIds.has(track.id) || seenTitles.has(key)) continue;
    seenIds.add(track.id);
    seenTitles.add(key);
    unique.push(track);
  }

  return unique;
}

async function fetchTracks(endpoint: string): Promise<Track[]> {
  const response = await fetchDeezer<DeezerListResponse<DeezerTrack>>(endpoint);
  const mapped = (response.data || [])
    .map(mapTrack)
    .filter((track): track is Track => track !== null);
  return deduplicateTracks(mapped);
}

interface DeezerTrackDetail {
  release_date?: string;
  explicit_lyrics?: boolean;
  album?: { title?: string; cover_big?: string; cover_medium?: string; release_date?: string };
}

/** Busca album e data de lancamento de uma faixa (falha silenciosa: devolve objeto vazio). */
export async function getTrackDetails(trackId: string): Promise<TrackDetails> {
  try {
    const data = await fetchDeezer<DeezerTrackDetail>(`/track/${trackId}`);
    const releaseDate = data.release_date || data.album?.release_date || undefined;
    const year = releaseDate ? parseInt(releaseDate.slice(0, 4), 10) : NaN;

    return {
      releaseDate,
      year: Number.isFinite(year) && year > 1900 ? year : undefined,
      albumTitle: data.album?.title,
      albumCover: data.album?.cover_big || data.album?.cover_medium,
      explicit: data.explicit_lyrics,
    };
  } catch {
    return {};
  }
}

/* -------------------------------------------------------------------------- */
/* Busca e listas de fontes                                                   */
/* -------------------------------------------------------------------------- */

function toArtistSources(list: DeezerListResponse<DeezerArtist>): Source[] {
  return (list.data || [])
    .filter((a) => a?.id && a.name)
    .map((artist) => ({
      id: String(artist.id),
      name: artist.name,
      type: 'artist' as const,
      image: artist.picture_medium,
      fans: artist.nb_fan || 0,
    }));
}

/** Artistas parecidos no Deezer. Lista vazia se a rede falhar. */
export async function relatedArtists(artistId: string): Promise<Source[]> {
  try {
    const related = await fetchDeezer<DeezerListResponse<DeezerArtist>>(
      `/artist/${encodeURIComponent(artistId)}/related?limit=5`
    );
    return toArtistSources(related).slice(0, 5);
  } catch {
    return [];
  }
}

function toPlaylistSources(list: DeezerListResponse<DeezerPlaylist>): Source[] {
  return (list.data || [])
    .filter((p) => p?.id && p.title)
    .map((playlist) => ({
      id: String(playlist.id),
      name: playlist.title,
      type: 'playlist' as const,
      image: playlist.picture_medium,
      tracksCount: playlist.nb_tracks || 0,
    }));
}

export async function searchCatalog(query: string, includePlaylist = true): Promise<Source[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const encoded = encodeURIComponent(trimmed);
  const [artistResult, playlistResult] = await Promise.allSettled([
    fetchDeezer<DeezerListResponse<DeezerArtist>>(`/search/artist?q=${encoded}&limit=6`),
    includePlaylist
      ? fetchDeezer<DeezerListResponse<DeezerPlaylist>>(`/search/playlist?q=${encoded}&limit=6`)
      : Promise.resolve({ data: [] } as DeezerListResponse<DeezerPlaylist>),
  ]);

  if (artistResult.status === 'rejected' && playlistResult.status === 'rejected') {
    throw new Error('SEARCH_FAILED');
  }

  const artists = artistResult.status === 'fulfilled' ? toArtistSources(artistResult.value) : [];
  const playlists = playlistResult.status === 'fulfilled' ? toPlaylistSources(playlistResult.value) : [];

  return [...artists, ...playlists];
}

const SEARCH_LIMIT = 18;

/** Busca somente artistas (vazio para consulta em branco; SEARCH_FAILED quando a requisicao falha). */
export async function searchArtists(query: string): Promise<Source[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  try {
    const response = await fetchDeezer<DeezerListResponse<DeezerArtist>>(
      `/search/artist?q=${encodeURIComponent(trimmed)}&limit=${SEARCH_LIMIT}`
    );
    return toArtistSources(response);
  } catch {
    throw new Error('SEARCH_FAILED');
  }
}

/** Busca somente playlists (vazio para consulta em branco; SEARCH_FAILED quando a requisicao falha). */
export async function searchPlaylists(query: string): Promise<Source[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  try {
    const response = await fetchDeezer<DeezerListResponse<DeezerPlaylist>>(
      `/search/playlist?q=${encodeURIComponent(trimmed)}&limit=${SEARCH_LIMIT}`
    );
    return toPlaylistSources(response);
  } catch {
    throw new Error('SEARCH_FAILED');
  }
}

export async function getGenres(): Promise<Source[]> {
  const response = await fetchDeezer<DeezerListResponse<DeezerGenre>>('/genre');
  return (response.data || [])
    .filter((genre) => genre.id > 0 && genre.name)
    .map((genre) => ({
      id: String(genre.id),
      type: 'genre' as const,
      name: genre.name,
      image: genre.picture_medium,
    }));
}

export async function getTrendingArtists(): Promise<Source[]> {
  const response = await fetchDeezer<DeezerListResponse<DeezerArtist>>('/chart/0/artists?limit=12');
  return toArtistSources(response);
}

export async function getTrendingPlaylists(): Promise<Source[]> {
  const response = await fetchDeezer<DeezerListResponse<DeezerPlaylist>>('/chart/0/playlists?limit=12');
  return toPlaylistSources(response);
}

export const DECADE_IDS = ['50', '60', '70', '80', '90', '00', '10', '20'] as const;
export type DecadeId = (typeof DECADE_IDS)[number];

const DECADE_QUERIES: Record<DecadeId, string[]> = {
  '50': ['anos 50', '50s hits', '1950s'],
  '60': ['anos 60', '60s hits', '1960s'],
  '70': ['anos 70', '70s hits', '1970s'],
  '80': ['anos 80', '80s hits', '80s'],
  '90': ['anos 90', '90s hits', '90s'],
  '00': ['anos 2000', '2000s hits', '2000s'],
  '10': ['anos 2010', '2010s hits', '2010s'],
  '20': ['anos 2020', '2020s hits', '2020s'],
};

async function resolvePlaylistSearch(queries: string[]): Promise<DeezerPlaylist> {
  const results = await Promise.allSettled(
    queries.map((query) =>
      fetchDeezer<DeezerListResponse<DeezerPlaylist>>(
        `/search/playlist?q=${encodeURIComponent(query)}&limit=10`
      )
    )
  );

  const playlists = results
    .flatMap((r) => (r.status === 'fulfilled' ? r.value.data || [] : []))
    .filter((p) => p?.id && (p.nb_tracks || 0) >= 30);

  if (playlists.length === 0) throw new Error('NO_DECADE_PLAYLIST');

  const unique = Array.from(new Map(playlists.map((p) => [p.id, p])).values());
  // Defensivo: o filtro acima ja garante nb_tracks >= 30, entao o "|| 0" nunca e usado aqui.
  /* v8 ignore next -- @preserve */
  unique.sort((a, b) => (b.nb_tracks || 0) - (a.nb_tracks || 0));
  const top = unique.slice(0, 3);
  return top[Math.floor(Math.random() * top.length)];
}

async function resolveDecadePlaylist(decadeId: string): Promise<DeezerPlaylist> {
  const queries = DECADE_QUERIES[decadeId as DecadeId];
  if (!queries) throw new Error('UNKNOWN_DECADE');
  return resolvePlaylistSearch(queries);
}

async function fetchRelatedTracks(artistId: string): Promise<Track[]> {
  const related = await fetchDeezer<DeezerListResponse<DeezerArtist>>(
    `/artist/${artistId}/related?limit=6`
  );
  const ids = (related.data || []).slice(0, 6).map((a) => a.id);
  const responses = await Promise.allSettled(ids.map((id) => fetchTracks(`/artist/${id}/top?limit=15`)));
  return responses.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
}

export interface LoadedSource {
  tracks: Track[];
  /** Nome a exibir (importante para "Surpreenda-me" e decadas). */
  label: string;
  image?: string;
}

const DNA_MAX_ARTISTS = 30;
const DNA_MAX_GENRES = 10;

/** Mix do DNA Musical: ate 30 artistas e 10 estilos favoritos (sem favoritos: chart global). */
async function fetchDnaTracks(taste?: MusicTaste): Promise<Track[]> {
  const artists = shuffleArray(taste?.favoriteArtists ?? []).slice(0, DNA_MAX_ARTISTS);
  const genres = shuffleArray(taste?.favoriteGenres ?? []).slice(0, DNA_MAX_GENRES);

  const results = await Promise.allSettled([
    ...artists.map((artist) => fetchTracks(`/artist/${artist.id}/top?limit=25`)),
    ...genres.flatMap((genre) => {
      // Gêneros salvos pelo cadastro vêm em slug ("metal"); o Deezer só entende o id numérico.
      const deezerId = /^\d+$/.test(genre.id) ? genre.id : genreStrategy(genre.id)?.deezerId;
      return deezerId ? [fetchTracks(`/chart/${deezerId}/tracks?limit=25`)] : [];
    }),
  ]);
  const tracks = deduplicateTracks(results.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])));

  return tracks.length > 0 ? tracks : fetchTracks('/chart/0/tracks?limit=100');
}

/* Cache de sessão das faixas já carregadas por fonte: abrir de novo o mesmo artista, gênero,
 * playlist ou sala não refaz a rede. Surpresa e DNA não entram (a escolha muda a cada vez). */
const SOURCE_CACHE_TTL_MS = 10 * 60 * 1000;
const SOURCE_CACHE_MAX = 40;
const sourceCache = new Map<string, { loaded: LoadedSource; timestamp: number }>();
const sourceInflight = new Map<string, Promise<LoadedSource>>();

function sourceCacheKey(source: Source, mode: GameMode): string | null {
  if (source.type === 'dna' || source.type === 'random') return null;
  // Só o modo artista junta artistas parecidos; o modo ano guarda as faixas já com o ano.
  const artist = source.type === 'artist' && mode === 'artist' ? 'artist' : 'any';
  const year = mode === 'year' ? 'year' : 'plain';
  return `${source.type}:${source.id}:${artist}:${year}`;
}

const YEAR_FILL_CONCURRENCY = 6;

/** Listas do Deezer (playlist, chart, gênero) omitem a data; o modo ano busca o detalhe da faixa. */
async function fillTrackYears(tracks: Track[]): Promise<Track[]> {
  const missing = tracks.filter((track) => typeof track.year !== 'number');
  if (missing.length === 0) return tracks;
  const years = new Map<string, number>();
  for (let i = 0; i < missing.length; i += YEAR_FILL_CONCURRENCY) {
    const batch = missing.slice(i, i + YEAR_FILL_CONCURRENCY);
    const details = await Promise.all(batch.map((track) => getTrackDetails(track.id)));
    batch.forEach((track, index) => {
      const year = details[index].year;
      if (typeof year === 'number') years.set(track.id, year);
    });
  }
  if (years.size === 0) return tracks;
  return tracks.map((track) => {
    const year = years.get(track.id);
    return year ? { ...track, year } : track;
  });
}

async function withYearIfNeeded(loaded: LoadedSource, mode: GameMode): Promise<LoadedSource> {
  if (mode !== 'year') return loaded;
  return { ...loaded, tracks: await fillTrackYears(loaded.tracks) };
}

function copyLoaded(loaded: LoadedSource): LoadedSource {
  return { ...loaded, tracks: [...loaded.tracks] };
}

export function clearSourceCache(): void {
  sourceCache.clear();
  sourceInflight.clear();
}

export async function getTracksForSource(
  source: Source,
  mode: GameMode,
  taste?: MusicTaste
): Promise<LoadedSource> {
  const key = sourceCacheKey(source, mode);
  if (!key) return withYearIfNeeded(await loadTracksForSource(source, mode, taste), mode);

  const hit = sourceCache.get(key);
  if (hit && Date.now() - hit.timestamp < SOURCE_CACHE_TTL_MS) return copyLoaded(hit.loaded);

  let pending = sourceInflight.get(key);
  if (!pending) {
    pending = loadTracksForSource(source, mode, taste)
      .then((loaded) => withYearIfNeeded(loaded, mode))
      .then((loaded) => {
        if (sourceCache.size >= SOURCE_CACHE_MAX) {
          const oldest = sourceCache.keys().next().value;
          if (oldest !== undefined) sourceCache.delete(oldest);
        }
        sourceCache.set(key, { loaded, timestamp: Date.now() });
        return loaded;
      })
      .finally(() => sourceInflight.delete(key));
    sourceInflight.set(key, pending);
  }
  return copyLoaded(await pending);
}

const MIN_GENRE_TRACKS = 20;

/** Gênero curado (id em slug): top do gênero oficial do Deezer e, se faltar faixa, playlists editoriais. */
async function loadCuratedGenre(source: Source): Promise<{ tracks: Track[]; image?: string }> {
  const strategy = genreStrategy(source.id);
  let tracks: Track[] = [];
  let image = source.image;

  if (strategy?.deezerId) {
    try {
      tracks = await fetchTracks(`/chart/${strategy.deezerId}/tracks?limit=100`);
    } catch {
      tracks = [];
    }
  }

  if (tracks.length < MIN_GENRE_TRACKS) {
    const queries = strategy?.queries ?? [`${source.name} hits`, source.name];
    const playlist = await resolvePlaylistSearch(queries);
    const fromPlaylist = await fetchTracks(`/playlist/${playlist.id}/tracks?limit=100`);
    tracks = deduplicateTracks([...tracks, ...fromPlaylist]);
    image = playlist.picture_medium ?? image;
  }
  return { tracks, image };
}

async function loadTracksForSource(
  source: Source,
  mode: GameMode,
  taste?: MusicTaste
): Promise<LoadedSource> {
  switch (source.type) {
    case 'dna':
      return { tracks: await fetchDnaTracks(taste), label: source.name, image: source.image };

    case 'artist': {
      let tracks = await fetchTracks(`/artist/${source.id}/top?limit=50`);
      // Modo artista exige variedade de artistas; tambem ajuda artistas com poucos previews.
      if (mode === 'artist' || tracks.length < 12) {
        try {
          tracks = deduplicateTracks([...tracks, ...(await fetchRelatedTracks(source.id))]);
        } catch {
          // Usa apenas as faixas do proprio artista.
        }
      }
      return { tracks, label: source.name, image: source.image };
    }

    case 'playlist':
      return {
        tracks: await fetchTracks(`/playlist/${source.id}/tracks?limit=100`),
        label: source.name,
        image: source.image,
      };

    case 'genre':
      if (source.id.startsWith('screen:') || source.id.startsWith('lang:')) {
        const queries = originQueries(source.id);
        if (!queries) throw new Error('UNKNOWN_SOURCE');
        const playlist = await resolvePlaylistSearch(queries);
        return {
          tracks: await fetchTracks(`/playlist/${playlist.id}/tracks?limit=100`),
          label: source.name,
          image: playlist.picture_medium ?? source.image,
        };
      }
      if (source.id.startsWith('geo:')) {
        const english = countryEnglish(source.id) ?? source.name;
        const playlist = await resolvePlaylistSearch([`${english} hits`, english]);
        return {
          tracks: await fetchTracks(`/playlist/${playlist.id}/tracks?limit=100`),
          label: source.name,
          image: playlist.picture_medium ?? source.image,
        };
      }
      if (/^\d+$/.test(source.id)) {
        return {
          tracks: await fetchTracks(`/chart/${source.id}/tracks?limit=100`),
          label: source.name,
          image: source.image,
        };
      }
      return { ...(await loadCuratedGenre(source)), label: source.name };

    case 'chart':
      return {
        tracks: await fetchTracks('/chart/0/tracks?limit=100'),
        label: source.name,
        image: source.image,
      };

    case 'decade': {
      const playlist = await resolveDecadePlaylist(source.id);
      return {
        tracks: await fetchTracks(`/playlist/${playlist.id}/tracks?limit=100`),
        label: source.name,
        image: playlist.picture_medium ?? source.image,
      };
    }

    case 'random': {
      const genres = await getGenres();
      if (genres.length === 0) throw new Error('NO_GENRES');
      const pick = genres[Math.floor(Math.random() * genres.length)];
      return {
        tracks: await fetchTracks(`/chart/${pick.id}/tracks?limit=100`),
        label: pick.name,
        image: pick.image,
      };
    }

    default:
      throw new Error('UNKNOWN_SOURCE');
  }
}

/* -------------------------------------------------------------------------- */
/* Geracao de perguntas                                                       */
/* -------------------------------------------------------------------------- */

function orderByDifficulty(tracks: Track[], difficulty: Difficulty, needed: number): Track[] {
  const sorted = [...tracks].sort((a, b) => b.rank - a.rank);
  const preferredSize = Math.ceil(sorted.length * 0.6);

  if (difficulty === 'medium' || preferredSize < needed) {
    return shuffleArray(sorted);
  }

  const preferred = difficulty === 'easy' ? sorted.slice(0, preferredSize) : sorted.slice(-preferredSize);
  const rest = sorted.filter((t) => !preferred.includes(t));
  return [...shuffleArray(preferred), ...shuffleArray(rest)];
}

function countDistinctArtists(tracks: Track[]): number {
  return new Set(tracks.map((t) => normalizeText(t.artist.name))).size;
}

function makeQuestion(track: Track, mode: GameMode, pool: Track[], id: string, choices = 4): Question {
  if (mode === 'complete') {
    return { id, track, kind: 'complete', options: [], correctAnswer: track.title };
  }

  if (mode === 'year' && track.year) {
    const correct = String(track.year);
    const options = [correct];
    for (const candidate of pool) {
      // Defensivo: no modo ano o pool ja foi filtrado para faixas com ano.
      /* v8 ignore next -- @preserve */
      if (!candidate.year) continue;
      const value = String(candidate.year);
      if (options.includes(value)) continue;
      options.push(value);
      if (options.length === choices) break;
    }
    for (const delta of [1, -1, 2, -2, 5, -5, 10, -10]) {
      if (options.length === choices) break;
      const value = String(track.year + delta);
      if (!options.includes(value)) options.push(value);
    }
    return {
      id,
      track,
      kind: 'year',
      options: shuffleArray(options),
      correctAnswer: correct,
    };
  }

  if (mode === 'artist') {
    const correct = track.artist.name;
    const correctKey = normalizeText(correct);
    const distractors: string[] = [];
    const seen = new Set<string>([correctKey]);

    for (const candidate of shuffleArray(pool)) {
      const key = normalizeText(candidate.artist.name);
      if (seen.has(key)) continue;
      seen.add(key);
      distractors.push(candidate.artist.name);
      if (distractors.length === choices - 1) break;
    }

    return {
      id,
      track,
      kind: 'artist',
      options: shuffleArray([correct, ...distractors]),
      correctAnswer: correct,
    };
  }

  const distractors = shuffleArray(pool.filter((t) => t.id !== track.id))
    .slice(0, choices - 1)
    .map((t) => t.title);

  return {
    id,
    track,
    kind: 'title',
    options: shuffleArray([track.title, ...distractors]),
    correctAnswer: track.title,
  };
}

export interface BuiltQuestions {
  questions: Question[];
  spares: Question[];
}

export function buildQuestions(tracks: Track[], settings: GameSettings): BuiltQuestions {
  const { mode, difficulty } = settings;
  let pool = tracks;

  if (mode === 'complete') {
    const typeable = pool.filter((t) => t.title.length <= 32 && countLetters(t.title) >= 3);
    if (typeable.length >= settings.questionsCount + MAX_SPARES) pool = typeable;
  }

  const endless = mode === 'survival' || mode === 'marathon';
  const target = endless ? Math.min(pool.length, 60) : settings.questionsCount;
  const minimum = endless ? 8 : Math.max(target, 4);

  if (mode === 'year') {
    pool = pool.filter((track) => typeof track.year === 'number');
  }

  if (pool.length < minimum) {
    throw new Error('NOT_ENOUGH_TRACKS');
  }
  if (mode === 'artist' && countDistinctArtists(pool) < 4) {
    throw new Error('NOT_ENOUGH_ARTISTS');
  }

  const choices = settings.choices === 3 || settings.choices === 5 ? settings.choices : 4;
  const ordered = orderByDifficulty(pool, difficulty, target + MAX_SPARES);
  const picked = ordered.slice(0, target);
  const spareTracks = ordered.slice(target, target + MAX_SPARES);

  return {
    questions: picked.map((track, i) => makeQuestion(track, mode, pool, String(i), choices)),
    spares: spareTracks.map((track, i) => makeQuestion(track, mode, pool, `s${i}`, choices)),
  };
}
