import { Difficulty, GameMode, QuestionKind, SnippetStart, Source } from './game';

export type RegionId = 'SA' | 'NA' | 'EU' | 'ASIA';
export const REGIONS: RegionId[] = ['SA', 'NA', 'EU', 'ASIA'];

export type RankedPlaylist = 'duel_1v1' | 'doubles_2v2' | 'arena_ffa';
export const RANKED_PLAYLISTS: RankedPlaylist[] = ['duel_1v1', 'doubles_2v2', 'arena_ffa'];

export type OnlineQueueType = RankedPlaylist | 'casual' | 'private';

export type MusicPlatformId = 'spotify' | 'youtube' | 'deezer' | 'tidal';
export const MUSIC_PLATFORMS: MusicPlatformId[] = ['spotify', 'youtube', 'deezer', 'tidal'];

export interface PlatformConnection {
  platform: MusicPlatformId;
  method: 'oauth' | 'public_link';
  externalName?: string;
  externalUrl?: string;
  artistsImported: number;
  syncedAt: string;
}

export interface LearnedAffinity {
  key: string;
  name: string;
  type: 'artist' | 'genre';
  image?: string;
  plays: number;
  correct: number;
  avgMs: number;
  weight: number;
}

export interface MusicTaste {
  userId: string;
  favoriteArtists: Source[];
  favoriteGenres: Source[];
  favoriteDecades: string[];
  learnedAffinities: LearnedAffinity[];
  connectedPlatforms: Partial<Record<MusicPlatformId, PlatformConnection>>;
  updatedAt?: string;
}

export interface UserProfile {
  id: string;
  username: string;
  displayName: string;
  friendCode: string;
  avatarUrl: string;
  bannerId: string;
  titleId: string;
  bio: string;
  region: RegionId;
  country: string;
  xp: number;
  level: number;
  gamesPlayed: number;
  wins: number;
  fastestMs: number | null;
  bestCombo: number;
  achievements: string[];
  createdAt: string;
  isAdmin?: boolean;
  banned?: boolean;
}

export interface PlayerRating {
  userId: string;
  playlist: RankedPlaylist;
  season: number;
  mmr: number;
  peakMmr: number;
  sigma: number;
  matchesPlayed: number;
  wins: number;
  losses: number;
  winStreak: number;
  /** 0 = Unranked, 1..21 = Bronze I..Grand Champion III, 22 = Supersonic Legend */
  tier: number;
  /** 0 em Unranked/SSL, 1..4 nos demais tiers */
  division: number;
  /** 0 = Sem recompensa, 1 = Bronze .. 8 = Supersonic Legend */
  seasonRewardLevel: number;
  /** 0..10 vitorias acumuladas para o proximo nivel de recompensa */
  seasonRewardWins: number;
}

export type PresenceState = 'online' | 'queue' | 'playing' | 'offline';

export interface FriendEntry {
  friendshipId: string;
  status: 'pending_incoming' | 'pending_outgoing' | 'accepted';
  profile: UserProfile;
  presence: PresenceState;
  roomCode?: string;
  /** Melhor rank entre as filas ranqueadas. */
  tier: number;
  division: number;
  mmr?: number;
}

export interface RoomInvite {
  id: string;
  fromUserId: string;
  fromName: string;
  fromAvatar: string;
  roomCode: string;
  playlistLabel: string;
  sentAt: number;
}

export interface OnlineMatchPlayer {
  actorKey: string;
  userId: string | null;
  displayName: string;
  avatarUrl: string;
  titleId: string;
  team: 0 | 1;
  mmrBefore: number;
  mmrAfter: number | null;
  tierBefore: number;
  tierAfter: number | null;
  divBefore: number;
  divAfter: number | null;
  rewardLevelAfter?: number | null;
  rewardWinsAfter?: number | null;
  score: number;
  combo: number;
  bestCombo: number;
  correct: number;
  fastestMs: number | null;
  placement: number | null;
  ready: boolean;
  /** Nível e XP da conta. Visitante fica em 1 e 0. */
  level: number;
  xp: number;
}

/** Ajustes da sala escolhidos pelo anfitrião (os mesmos do modo solo que fazem sentido online). */
export interface RoomSettings {
  choices?: 3 | 4 | 5;
  hideCover?: boolean;
  snippetStart?: SnippetStart;
  /** Duração total da maratona, em segundos. */
  marathonSeconds?: number;
}

export interface OnlineMatch {
  id: string;
  code: string;
  playlist: OnlineQueueType;
  isRanked: boolean;
  region: RegionId;
  hostActorKey: string;
  status: 'lobby' | 'voting' | 'loading' | 'playing' | 'finished';
  mode: GameMode;
  difficulty: Difficulty;
  questionsCount: number;
  maxPlayers: number;
  listed: boolean;
  themeCandidates: Source[];
  themeVotes: Record<string, number>;
  selectedSource: Source | null;
  currentRound: number;
  roundStartedAt: string | null;
  settings: RoomSettings;
}

export interface OnlineRoundPublic {
  roundIndex: number;
  trackId: string;
  previewUrl: string;
  coverUrl: string;
  kind: QuestionKind;
  options: string[];
  limitMs: number;
}

export interface OnlineRoundAnswerEntry {
  actorKey: string;
  answer: string | null;
  correct: boolean;
  points: number;
  multiplier: number;
  elapsedMs: number;
}

export interface OnlineRoundReveal {
  roundIndex: number;
  correctAnswer: string;
  title: string;
  artistName: string;
  albumTitle: string;
  releaseYear: number | null;
  answers: OnlineRoundAnswerEntry[];
}

export function detectDefaultRegion(): RegionId {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (
      tz.startsWith('America/Sao_Paulo') ||
      tz.startsWith('America/Buenos_Aires') ||
      tz.startsWith('America/Argentina') ||
      tz.startsWith('America/Santiago') ||
      tz.startsWith('America/Bogota') ||
      tz.startsWith('America/Lima') ||
      tz.startsWith('America/Montevideo') ||
      tz.startsWith('America/Recife') ||
      tz.startsWith('America/Fortaleza') ||
      tz.startsWith('America/Manaus')
    ) {
      return 'SA';
    }
    if (tz.startsWith('America/')) return 'NA';
    if (tz.startsWith('Asia/') || tz.startsWith('Australia/') || tz.startsWith('Pacific/')) return 'ASIA';
    if (tz.startsWith('Europe/') || tz.startsWith('Africa/')) return 'EU';
  } catch {
    // Ignora falha de deteccao.
  }
  return 'SA';
}
