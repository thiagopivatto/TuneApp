// Fixtures tipadas do grupo g10 (Profile + MusicConnectionsPanel).
import { vi } from 'vitest';
import type { Session, User } from '@supabase/supabase-js';
import type { useAuth } from '../../src/context/AuthContext';
import type {
  FriendEntry,
  MusicTaste,
  PlatformConnection,
  PlayerRating,
  RankedPlaylist,
  UserProfile,
} from '../../src/types/online';
import type { Source } from '../../src/types/game';

export type AuthValue = ReturnType<typeof useAuth>;

export function makeRating(playlist: RankedPlaylist, overrides: Partial<PlayerRating> = {}): PlayerRating {
  return {
    userId: 'u1',
    playlist,
    season: 1,
    mmr: 600,
    peakMmr: 600,
    sigma: 300,
    matchesPlayed: 0,
    wins: 0,
    losses: 0,
    winStreak: 0,
    tier: 0,
    division: 0,
    seasonRewardLevel: 0,
    seasonRewardWins: 0,
    ...overrides,
  };
}

export function makeRatings(
  overrides: Partial<Record<RankedPlaylist, Partial<PlayerRating>>> = {}
): Record<RankedPlaylist, PlayerRating> {
  return {
    duel_1v1: makeRating('duel_1v1', overrides.duel_1v1),
    doubles_2v2: makeRating('doubles_2v2', overrides.doubles_2v2),
    arena_ffa: makeRating('arena_ffa', overrides.arena_ffa),
  };
}

export function makeTaste(overrides: Partial<MusicTaste> = {}): MusicTaste {
  return {
    userId: 'u1',
    favoriteArtists: [],
    favoriteGenres: [],
    favoriteDecades: [],
    learnedAffinities: [],
    connectedPlatforms: {},
    ...overrides,
  };
}

export function makeSource(id: string, type: Source['type'] = 'artist', overrides: Partial<Source> = {}): Source {
  return { id, type, name: `Nome ${id}`, ...overrides };
}

export function makeConnection(
  platform: PlatformConnection['platform'],
  overrides: Partial<PlatformConnection> = {}
): PlatformConnection {
  return {
    platform,
    method: 'public_link',
    externalName: 'Minha Conta',
    artistsImported: 5,
    syncedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

export function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: 'u1',
    username: 'tunefan',
    displayName: 'Tune Fan',
    friendCode: 'TUNE-1234',
    avatarUrl: '🎸',
    bannerId: 'neon_sunset',
    titleId: 'speed_demon',
    bio: 'Amo musica',
    region: 'EU',
    country: 'BR',
    xp: 100,
    level: 7,
    gamesPlayed: 42,
    wins: 21,
    fastestMs: 1234,
    bestCombo: 9,
    achievements: ['first_game'],
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

export function makeFriend(overrides: Partial<FriendEntry> & { profileId?: string } = {}): FriendEntry {
  const { profileId = 'f1', ...rest } = overrides;
  return {
    friendshipId: `fs_${profileId}`,
    status: 'accepted',
    profile: makeProfile({ id: profileId, username: `user_${profileId}`, displayName: `Amigo ${profileId}` }),
    presence: 'offline',
    tier: 0,
    division: 0,
    ...rest,
  };
}

export function makeUser(id = 'u1'): User {
  return { id, email: `${id}@tune.app`, app_metadata: {}, user_metadata: {} } as unknown as User;
}

export function makeSession(options: { providerToken?: string | null; provider?: string } = {}): Session {
  const { providerToken = null, provider } = options;
  return {
    access_token: 'at',
    refresh_token: 'rt',
    expires_in: 3600,
    token_type: 'bearer',
    provider_token: providerToken,
    user: { ...makeUser(), app_metadata: provider ? { provider } : {} },
  } as unknown as Session;
}

/** Valor padrao: usuario autenticado, sem perfil na nuvem carregado. */
export function makeAuth(overrides: Partial<AuthValue> = {}): AuthValue {
  const base = {
    loading: false,
    isConfigured: true,
    isAuthenticated: true,
    isGuest: false,
    actorKey: 'user:u1',
    user: makeUser('u1'),
    session: null,
    profile: null,
    guest: { id: 'guest_x', displayName: 'Guest#1', avatarUrl: '🎧', region: 'SA' },
    displayName: 'Eu Mesmo',
    avatarUrl: '🎧',
    titleId: 'rookie_listener',
    region: 'SA',
    ratings: makeRatings(),
    taste: makeTaste(),
    onlinePresence: {},
    incomingInvite: null,
    authModalOpen: false,
    authModalTab: 'signup',
    authModalReason: null,
    authError: null,
    clearAuthError: vi.fn(),
    openAuthModal: vi.fn(),
    closeAuthModal: vi.fn(),
    dismissInvite: vi.fn(),
    signUpQuick: vi.fn(async () => ({ needsConfirmation: false })),
    signInPassword: vi.fn(async () => undefined),
    signInSocial: vi.fn(async () => undefined),
    continueAsGuest: vi.fn(),
    updateGuest: vi.fn(),
    signOut: vi.fn(async () => undefined),
    refreshProfile: vi.fn(async () => undefined),
    updateProfile: vi.fn(async () => undefined),
    updateTaste: vi.fn(async () => undefined),
    recordMatchTaste: vi.fn(async () => undefined),
    setPresenceActivity: vi.fn(),
    sendRoomInvite: vi.fn(async () => undefined),
  } satisfies AuthValue;
  return { ...base, ...overrides };
}

/** Valor de um visitante (sem login). */
export function makeGuestAuth(overrides: Partial<AuthValue> = {}): AuthValue {
  return makeAuth({ isAuthenticated: false, isGuest: true, user: null, ...overrides });
}
