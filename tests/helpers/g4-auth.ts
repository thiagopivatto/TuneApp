// Fixture tipada do valor de `useAuth()` para os testes do grupo g4.
import { vi } from 'vitest';
import type { useAuth } from '../../src/context/AuthContext';
import type { PlayerRating, RankedPlaylist } from '../../src/types/online';

export type AuthValue = ReturnType<typeof useAuth>;

export function makeRating(playlist: RankedPlaylist, matchesPlayed = 0): PlayerRating {
  return {
    userId: 'u1',
    playlist,
    season: 1,
    mmr: 600,
    peakMmr: 600,
    sigma: 300,
    matchesPlayed,
    wins: 0,
    losses: 0,
    winStreak: 0,
    tier: 0,
    division: 0,
    seasonRewardLevel: 0,
    seasonRewardWins: 0,
  };
}

export function makeAuth(overrides: Partial<AuthValue> = {}): AuthValue {
  const base = {
    loading: false,
    isConfigured: true,
    isAuthenticated: true,
    isGuest: false,
    actorKey: 'user:me',
    user: null,
    session: null,
    profile: null,
    guest: { id: 'guest_x', displayName: 'Guest#1', avatarUrl: '🎧', region: 'SA' },
    displayName: 'Me',
    avatarUrl: '🎧',
    titleId: 'rookie_listener',
    region: 'SA',
    ratings: {
      duel_1v1: makeRating('duel_1v1', 7),
      doubles_2v2: makeRating('doubles_2v2', 3),
      arena_ffa: makeRating('arena_ffa', 0),
    },
    taste: {
      userId: 'u1',
      favoriteArtists: [],
      favoriteGenres: [],
      favoriteDecades: [],
      learnedAffinities: [],
      connectedPlatforms: {},
    },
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
