import { supabase } from '../lib/supabase';
import { saveNotice } from './social';
import { Source } from '../types/game';
import {
  FriendEntry,
  LearnedAffinity,
  MusicTaste,
  PlayerRating,
  RANKED_PLAYLISTS,
  RankedPlaylist,
  RegionId,
  UserProfile,
  detectDefaultRegion,
} from '../types/online';
import { GameSummary } from '../game/summary';
import { loadProgress } from '../storage/progress';
import { levelFromScore } from '../game/scoring';

const LOCAL_TASTE_KEY = 'tuneapp.taste.v1';

export const AVATAR_GROUPS = {
  music: [
    '🎧', '🎸', '🎹', '🥁', '🎷', '🎺', '🎤', '🎻', '🪕', '🪗',
    '🎵', '🎶', '🎼', '📻', '📀', '💿', '🎙️', '📯', '🪘', '🎚️',
    '🎛️', '🔔', '🔕', '🪇', '🪈', '🪉', '🎟️', '🎫', '🎬', '📽️',
    '🎭', '🎪', '🎠', '🎡',
  ],
  animals: [
    '🦊', '🐺', '🐱', '🐶', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷',
    '🐸', '🐵', '🐔', '🐧', '🐦', '🐤', '🦆', '🦅', '🦉', '🦇',
    '🦄', '🐴', '🐝', '🐛', '🦋', '🐌', '🐞', '🐜', '🐢', '🐍',
    '🐙', '🦑', '🦐',
  ],
  faces: [
    '😀', '😎', '🤩', '😍', '🥳', '😜', '😇', '🤓', '😴', '🤠',
    '👻', '🤖', '👽', '😺', '😸', '😹', '😻', '😼', '😽', '🙀',
    '😈', '💀', '🤡', '👹', '👺', '😤', '😡', '🥶', '🥵', '🤯',
    '🤗', '🫡', '🥸',
  ],
} as const;

export const AVATAR_PRESETS = [
  ...AVATAR_GROUPS.music,
  ...AVATAR_GROUPS.animals,
  ...AVATAR_GROUPS.faces,
];

export const BANNER_PRESETS: { id: string; gradient: string }[] = [
  { id: 'cyber_wave', gradient: 'from-[#0ea5e9] via-[#6366f1] to-[#a855f7]' },
  { id: 'neon_sunset', gradient: 'from-[#f97316] via-[#ec4899] to-[#8b5cf6]' },
  { id: 'emerald_pulse', gradient: 'from-[#10b981] via-[#06b6d4] to-[#3b82f6]' },
  { id: 'royal_nebula', gradient: 'from-[#4f46e5] via-[#9333ea] to-[#ec4899]' },
  { id: 'crimson_flame', gradient: 'from-[#ef4444] via-[#f59e0b] to-[#eab308]' },
  { id: 'ssl_aurora', gradient: 'from-[#f472b6] via-[#e879f9] to-[#67e8f9]' },
];

export const TITLE_IDS = [
  'rookie_listener',
  'speed_demon',
  'combo_master',
  'hit_hunter',
  'gold_challenger',
  'grand_champion',
  'supersonic_legend',
] as const;

/** Cada título exige uma conquista. Sem ela, o título fica bloqueado. */
export const TITLE_UNLOCK: Record<(typeof TITLE_IDS)[number], string> = {
  rookie_listener: 'first_game',
  speed_demon: 'speedster',
  combo_master: 'combo5',
  hit_hunter: 'explorer',
  gold_challenger: 'hard_hero',
  grand_champion: 'veteran',
  supersonic_legend: 'level_5',
};

export function isTitleUnlocked(titleId: string, achievements: string[]): boolean {
  const needed = TITLE_UNLOCK[titleId as (typeof TITLE_IDS)[number]];
  return Boolean(needed && achievements.includes(needed));
}

export function bannerGradient(bannerId: string): string {
  return BANNER_PRESETS.find((b) => b.id === bannerId)?.gradient ?? BANNER_PRESETS[0].gradient;
}

export function createEmptyTaste(userId = 'guest'): MusicTaste {
  return {
    userId,
    favoriteArtists: [],
    favoriteGenres: [],
    favoriteDecades: [],
    learnedAffinities: [],
    connectedPlatforms: {},
  };
}

export function createDefaultRating(userId: string, playlist: RankedPlaylist): PlayerRating {
  return {
    userId,
    playlist,
    season: 1,
    mmr: 600,
    peakMmr: 600,
    sigma: 8.333,
    matchesPlayed: 0,
    wins: 0,
    losses: 0,
    winStreak: 0,
    tier: 0,
    division: 0,
    seasonRewardLevel: 0,
    seasonRewardWins: 0,
  };
}

export function createDefaultRatingsMap(userId = 'guest'): Record<RankedPlaylist, PlayerRating> {
  return {
    duel_1v1: createDefaultRating(userId, 'duel_1v1'),
    doubles_2v2: createDefaultRating(userId, 'doubles_2v2'),
    arena_ffa: createDefaultRating(userId, 'arena_ffa'),
  };
}

export function loadLocalTaste(): MusicTaste {
  try {
    const raw = localStorage.getItem(LOCAL_TASTE_KEY);
    if (!raw) return createEmptyTaste('guest');
    const parsed = JSON.parse(raw) as Partial<MusicTaste>;
    return { ...createEmptyTaste('guest'), ...parsed };
  } catch {
    return createEmptyTaste('guest');
  }
}

export function saveLocalTaste(taste: MusicTaste): void {
  try {
    localStorage.setItem(LOCAL_TASTE_KEY, JSON.stringify(taste));
  } catch {
    // Sem espaco local.
  }
}

/* ---------------------------- Mapeadores SQL ----------------------------- */
function mapProfileRow(row: Record<string, unknown>): UserProfile {
  return {
    id: String(row.id),
    username: String(row.username ?? 'player'),
    displayName: String(row.display_name ?? row.username ?? 'Player'),
    friendCode: String(row.friend_code ?? 'TUNE-0000'),
    avatarUrl: String(row.avatar_url ?? '🎧'),
    bannerId: String(row.banner_id ?? 'cyber_wave'),
    titleId: String(row.title_id ?? 'rookie_listener'),
    bio: String(row.bio ?? ''),
    region: (row.region as RegionId) ?? detectDefaultRegion(),
    country: String(row.country ?? 'BR'),
    xp: Number(row.xp ?? 0),
    level: Number(row.level ?? 1),
    gamesPlayed: Number(row.games_played ?? 0),
    wins: Number(row.wins ?? 0),
    fastestMs: row.fastest_ms !== null && row.fastest_ms !== undefined ? Number(row.fastest_ms) : null,
    bestCombo: Number(row.best_combo ?? 0),
    achievements: Array.isArray(row.achievements) ? (row.achievements as string[]) : [],
    createdAt: String(row.created_at ?? new Date().toISOString()),
    isAdmin: row.is_admin === true,
    banned: row.banned === true,
  };
}

function mapRatingRow(row: Record<string, unknown>): PlayerRating {
  return {
    userId: String(row.user_id),
    playlist: row.playlist as RankedPlaylist,
    season: Number(row.season ?? 1),
    mmr: Number(row.mmr ?? 600),
    peakMmr: Number(row.peak_mmr ?? 600),
    sigma: Number(row.sigma ?? 8.333),
    matchesPlayed: Number(row.matches_played ?? 0),
    wins: Number(row.wins ?? 0),
    losses: Number(row.losses ?? 0),
    winStreak: Number(row.win_streak ?? 0),
    tier: Number(row.tier ?? 0),
    division: Number(row.division ?? 0),
    seasonRewardLevel: Number(row.season_reward_level ?? 0),
    seasonRewardWins: Number(row.season_reward_wins ?? 0),
  };
}

function mapTasteRow(userId: string, row: Record<string, unknown> | null): MusicTaste {
  if (!row) return createEmptyTaste(userId);
  return {
    userId,
    favoriteArtists: Array.isArray(row.favorite_artists) ? (row.favorite_artists as Source[]) : [],
    favoriteGenres: Array.isArray(row.favorite_genres) ? (row.favorite_genres as Source[]) : [],
    favoriteDecades: Array.isArray(row.favorite_decades) ? (row.favorite_decades as string[]) : [],
    learnedAffinities: Array.isArray(row.learned_affinities) ? (row.learned_affinities as LearnedAffinity[]) : [],
    connectedPlatforms:
      row.connected_platforms && typeof row.connected_platforms === 'object'
        ? (row.connected_platforms as MusicTaste['connectedPlatforms'])
        : {},
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

/* -------------------------- Leitura e escrita DB ------------------------- */
export async function fetchUserProfileBundle(userId: string): Promise<{
  profile: UserProfile | null;
  ratings: Record<RankedPlaylist, PlayerRating>;
  taste: MusicTaste;
}> {
  const ratings = createDefaultRatingsMap(userId);
  if (!supabase) {
    return { profile: null, ratings, taste: loadLocalTaste() };
  }

  const [{ data: profileRow }, { data: ratingRows }, { data: tasteRow }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabase.from('player_ratings').select('*').eq('user_id', userId).eq('season', 1),
    supabase.from('music_taste').select('*').eq('user_id', userId).maybeSingle(),
  ]);

  if (Array.isArray(ratingRows)) {
    for (const r of ratingRows) {
      const mapped = mapRatingRow(r as Record<string, unknown>);
      if (RANKED_PLAYLISTS.includes(mapped.playlist)) {
        ratings[mapped.playlist] = mapped;
      }
    }
  }

  return {
    profile: profileRow ? mapProfileRow(profileRow as Record<string, unknown>) : null,
    ratings,
    taste: mapTasteRow(userId, (tasteRow as Record<string, unknown> | null) ?? null),
  };
}

export async function fetchPublicProfile(userId: string): Promise<{
  profile: UserProfile | null;
  ratings: Record<RankedPlaylist, PlayerRating>;
  taste: MusicTaste;
}> {
  return fetchUserProfileBundle(userId);
}

export async function updateCloudProfile(
  userId: string,
  patch: Partial<{
    username: string;
    displayName: string;
    avatarUrl: string;
    bannerId: string;
    titleId: string;
    bio: string;
    region: RegionId;
    country: string;
    achievements: string[];
  }>
): Promise<UserProfile | null> {
  if (!supabase) return null;
  const dbPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.username !== undefined) dbPatch.username = patch.username.trim().toLowerCase();
  if (patch.displayName !== undefined) dbPatch.display_name = patch.displayName.trim();
  if (patch.avatarUrl !== undefined) dbPatch.avatar_url = patch.avatarUrl;
  if (patch.bannerId !== undefined) dbPatch.banner_id = patch.bannerId;
  if (patch.titleId !== undefined) dbPatch.title_id = patch.titleId;
  if (patch.bio !== undefined) dbPatch.bio = patch.bio.slice(0, 120);
  if (patch.region !== undefined) dbPatch.region = patch.region;
  if (patch.country !== undefined) dbPatch.country = patch.country;
  if (patch.achievements !== undefined) dbPatch.achievements = patch.achievements;

  const { data, error } = await supabase.from('profiles').update(dbPatch).eq('id', userId).select('*').single();
  if (error) throw new Error(error.message);
  return data ? mapProfileRow(data as Record<string, unknown>) : null;
}

export async function saveCloudMusicTaste(userId: string, taste: MusicTaste): Promise<void> {
  saveLocalTaste(taste);
  if (!supabase) return;
  await supabase.from('music_taste').upsert({
    user_id: userId,
    favorite_artists: taste.favoriteArtists,
    favorite_genres: taste.favoriteGenres,
    favorite_decades: taste.favoriteDecades,
    learned_affinities: taste.learnedAffinities,
    connected_platforms: taste.connectedPlatforms,
    updated_at: new Date().toISOString(),
  });
}

/** Migra progresso local (modo anonimo) para o perfil recem-criado uma unica vez. */
export async function migrateLocalProgressIfNeeded(userId: string, current: UserProfile): Promise<void> {
  if (!supabase) return;
  const flagKey = `tuneapp.migrated.${userId}`;
  if (localStorage.getItem(flagKey)) return;

  const local = loadProgress();
  const localTaste = loadLocalTaste();
  localStorage.setItem(flagKey, '1');

  if (local.gamesPlayed > 0 && current.gamesPlayed === 0) {
    const mergedXp = Math.max(current.xp, Math.round(local.totalScore / 5));
    const mergedLevel = Math.max(current.level, levelFromScore(local.totalScore).level);
    await supabase
      .from('profiles')
      .update({
        xp: mergedXp,
        level: mergedLevel,
        games_played: local.gamesPlayed,
        best_combo: Math.max(current.bestCombo, local.bestCombo),
        fastest_ms:
          local.fastestMs !== null && (current.fastestMs === null || local.fastestMs < current.fastestMs)
            ? local.fastestMs
            : current.fastestMs,
        achievements: Array.from(new Set([...current.achievements, ...local.achievements])),
      })
      .eq('id', userId);
  }

  const recentArtists = local.recents.filter((s) => s.type === 'artist');
  const recentGenres = local.recents.filter((s) => s.type === 'genre');
  if (
    recentArtists.length > 0 ||
    recentGenres.length > 0 ||
    localTaste.favoriteArtists.length > 0 ||
    localTaste.favoriteGenres.length > 0
  ) {
    const { data: existing } = await supabase.from('music_taste').select('*').eq('user_id', userId).maybeSingle();
    const cloudTaste = mapTasteRow(userId, (existing as Record<string, unknown> | null) ?? null);
    const dedupe = (items: Source[]) => {
      const seen = new Set<string>();
      return items.filter((item) => {
        const k = `${item.type}:${item.id}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    };
    await saveCloudMusicTaste(userId, {
      ...cloudTaste,
      favoriteArtists: dedupe([...cloudTaste.favoriteArtists, ...localTaste.favoriteArtists, ...recentArtists]).slice(
        0,
        24
      ),
      favoriteGenres: dedupe([...cloudTaste.favoriteGenres, ...localTaste.favoriteGenres, ...recentGenres]).slice(0, 16),
      favoriteDecades: Array.from(new Set([...cloudTaste.favoriteDecades, ...localTaste.favoriteDecades])),
      learnedAffinities:
        cloudTaste.learnedAffinities.length > 0 ? cloudTaste.learnedAffinities : localTaste.learnedAffinities,
    });
  }
}

/** Nota de 0 a 100: o acerto pesa mais e jogar mais vezes sobe até um teto. */
export function artistNote(plays: number, correct: number): number {
  if (plays <= 0) return 0;
  const accuracy = correct / plays;
  const volume = Math.min(30, plays * 3);
  return Math.round(Math.min(100, accuracy * 70 + volume));
}

/** Aprende automaticamente as bandas e generos que a pessoa mais joga e acerta rapido. */
export function computeUpdatedAffinities(summary: GameSummary, current: MusicTaste): MusicTaste {
  const map = new Map<string, LearnedAffinity>();
  for (const item of current.learnedAffinities) {
    map.set(item.key, { ...item });
  }

  const bump = (
    key: string,
    name: string,
    type: 'artist' | 'genre',
    image: string | undefined,
    correct: boolean,
    elapsedMs: number
  ) => {
    const prev = map.get(key) ?? {
      key,
      name,
      type,
      image,
      plays: 0,
      correct: 0,
      avgMs: elapsedMs,
      weight: 0,
    };
    const plays = prev.plays + 1;
    const nextCorrect = prev.correct + (correct ? 1 : 0);
    const avgMs = Math.round((prev.avgMs * prev.plays + elapsedMs) / plays);
    const speedBonus = correct ? Math.max(0.2, (12000 - Math.min(12000, elapsedMs)) / 10000) : 0;
    const weight = Number((prev.weight + (correct ? 1.2 + speedBonus : 0.25)).toFixed(2));
    map.set(key, { key, name, type, image: image ?? prev.image, plays, correct: nextCorrect, avgMs, weight });
  };

  const src = summary.session.source;
  for (const round of summary.history) {
    const ans = round.answers[0];
    if (!ans) continue;
    const artist = round.question.track.artist;
    bump(
      `artist:${artist.id}`,
      artist.name,
      'artist',
      round.question.track.album.cover,
      ans.correct,
      ans.elapsedMs
    );
    if (src.type === 'genre') {
      bump(`genre:${src.id}`, src.name, 'genre', src.image, ans.correct, ans.elapsedMs);
    }
  }

  const learnedAffinities = Array.from(map.values())
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 18);

  return { ...current, learnedAffinities };
}

/** Gera candidatos de tema para votacao no lobby com base no DNA musical do jogador. */
export function buildTasteCandidates(taste: MusicTaste): Source[] {
  const candidates: Source[] = [
    ...taste.favoriteArtists,
    ...taste.favoriteGenres,
    ...taste.learnedAffinities.slice(0, 4).map((a) => ({
      id: a.key.split(':')[1] ?? a.key,
      type: a.type,
      name: a.name,
      image: a.image,
    })),
  ];
  const seen = new Set<string>();
  return candidates
    .filter((s) => {
      const k = `${s.type}:${s.id}`;
      if (!s.id || seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, 4);
}

/* ------------------------ Leaderboard e Amizades ------------------------- */
export interface LeaderboardRow {
  rank: number;
  userId: string;
  displayName: string;
  username: string;
  avatarUrl: string;
  region: RegionId;
  mmr: number;
  tier: number;
  division: number;
  wins: number;
  matchesPlayed: number;
  level: number;
  xp: number;
}

export async function fetchLeaderboard(
  playlist: RankedPlaylist,
  regionFilter: RegionId | 'GLOBAL'
): Promise<LeaderboardRow[]> {
  if (!supabase) return [];
  const { data } = await supabase
    .from('player_ratings')
    .select('user_id, mmr, tier, division, wins, matches_played, profiles!inner(display_name, username, avatar_url, region, level, xp)')
    .eq('playlist', playlist)
    .eq('season', 1)
    .gt('matches_played', 0)
    .order('mmr', { ascending: false })
    .limit(40);

  if (!Array.isArray(data)) return [];

  const filtered = data.filter((row) => {
    const prof = (row as { profiles?: { region?: string } }).profiles;
    if (regionFilter === 'GLOBAL') return true;
    return prof?.region === regionFilter;
  });

  return filtered.slice(0, 20).map((row, idx) => {
    const r = row as Record<string, unknown>;
    const prof = (r.profiles ?? {}) as Record<string, unknown>;
    return {
      rank: idx + 1,
      userId: String(r.user_id),
      displayName: String(prof.display_name ?? 'Player'),
      username: String(prof.username ?? 'player'),
      avatarUrl: String(prof.avatar_url ?? '🎧'),
      region: (prof.region as RegionId) ?? 'SA',
      mmr: Number(r.mmr ?? 600),
      tier: Number(r.tier ?? 0),
      division: Number(r.division ?? 0),
      wins: Number(r.wins ?? 0),
      matchesPlayed: Number(r.matches_played ?? 0),
      level: Number(prof.level ?? 1),
      xp: Number(prof.xp ?? 0),
    };
  });
}

export async function fetchFriendsList(userId: string): Promise<FriendEntry[]> {
  if (!supabase) return [];
  const { data } = await supabase
    .from('friendships')
    .select('*')
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
    .order('created_at', { ascending: false });

  if (!Array.isArray(data) || data.length === 0) return [];

  const otherIds = data.map((f) =>
    String(f.requester_id) === userId ? String(f.addressee_id) : String(f.requester_id)
  );
  const { data: profiles } = await supabase.from('profiles').select('*').in('id', otherIds);
  const byId = new Map<string, UserProfile>();
  (profiles ?? []).forEach((p) => {
    const mapped = mapProfileRow(p as Record<string, unknown>);
    byId.set(mapped.id, mapped);
  });

  const bestRank = new Map<string, { tier: number; division: number; mmr: number }>();
  const { data: ratingRows } = await supabase
    .from('player_ratings')
    .select('user_id, tier, division, mmr')
    .in('user_id', otherIds)
    .eq('season', 1);
  for (const row of ratingRows ?? []) {
    const record = row as Record<string, unknown>;
    const id = String(record.user_id ?? '');
    const next = {
      tier: Number(record.tier ?? 0),
      division: Number(record.division ?? 0),
      mmr: Number(record.mmr ?? 0),
    };
    const prev = bestRank.get(id);
    if (!prev || next.tier > prev.tier || (next.tier === prev.tier && next.mmr > prev.mmr)) {
      bestRank.set(id, next);
    }
  }

  const out: FriendEntry[] = [];
  for (const f of data) {
    const isRequester = String(f.requester_id) === userId;
    const otherId = isRequester ? String(f.addressee_id) : String(f.requester_id);
    const prof = byId.get(otherId);
    if (!prof) continue;
    const status =
      f.status === 'accepted'
        ? 'accepted'
        : isRequester
          ? 'pending_outgoing'
          : 'pending_incoming';
    out.push({
      friendshipId: String(f.id),
      status,
      profile: prof,
      presence: 'offline',
      tier: bestRank.get(otherId)?.tier ?? 0,
      division: bestRank.get(otherId)?.division ?? 0,
      mmr: bestRank.get(otherId)?.mmr ?? 0,
    });
  }
  return out;
}

export async function sendFriendRequest(userId: string, query: string): Promise<void> {
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED');
  const clean = query.trim().replace(/^@/, '');
  if (!clean) throw new Error('USER_NOT_FOUND');

  const { data: target } = await supabase.from('profiles').select('id').ilike('username', clean).maybeSingle();

  if (!target?.id || String(target.id) === userId) {
    throw new Error('USER_NOT_FOUND');
  }

  const targetId = String(target.id);
  const { data: existing } = await supabase
    .from('friendships')
    .select('id')
    .or(
      `and(requester_id.eq.${userId},addressee_id.eq.${targetId}),and(requester_id.eq.${targetId},addressee_id.eq.${userId})`
    )
    .maybeSingle();

  if (existing) return;

  const { error } = await supabase.from('friendships').insert({
    requester_id: userId,
    addressee_id: targetId,
    status: 'pending',
  });
  if (error) throw new Error(error.message);
  void saveNotice(targetId, 'friend_request', { fromUserId: userId });
}

export interface ProfileHit {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string;
}

/** Procura jogadores pelo nome ou @usuário para o pop-up de adicionar amigo (até 8, sem você mesmo). */
export async function searchProfiles(userId: string, query: string): Promise<ProfileHit[]> {
  if (!supabase) return [];
  // Tira os caracteres que têm significado no filtro do PostgREST/ILIKE (nada de injetar condições).
  const clean = query
    .trim()
    .replace(/^@/, '')
    .replace(/[%_,()*:\\"']/g, '')
    .slice(0, 30);
  if (clean.length < 2) return [];
  const { data } = await supabase
    .from('profiles')
    .select('id, username, display_name, avatar_url')
    .or(`username.ilike.%${clean}%,display_name.ilike.%${clean}%`)
    .neq('id', userId)
    .limit(8);
  return (Array.isArray(data) ? data : []).map((row) => ({
    id: String(row.id),
    username: String(row.username ?? ''),
    displayName: String(row.display_name ?? row.username ?? 'Player'),
    avatarUrl: String(row.avatar_url ?? '🎧'),
  }));
}

export async function respondToFriendRequest(friendshipId: string, accept: boolean): Promise<void> {
  if (!supabase) return;
  if (accept) {
    await supabase.from('friendships').update({ status: 'accepted' }).eq('id', friendshipId);
  } else {
    await supabase.from('friendships').delete().eq('id', friendshipId);
  }
}
