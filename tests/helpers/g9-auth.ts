// Fixture tipada do valor de `useAuth()` para os testes do grupo g9 (Home e seletores).
import { vi } from 'vitest';
import type { useAuth } from '../../src/context/AuthContext';
import type { MusicTaste, PlayerRating, RankedPlaylist } from '../../src/types/online';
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

export function makeSource(overrides: Partial<Source> = {}): Source {
  return { id: '1', type: 'artist', name: 'Artist One', ...overrides };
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
      duel_1v1: makeRating('duel_1v1'),
      doubles_2v2: makeRating('doubles_2v2'),
      arena_ffa: makeRating('arena_ffa'),
    },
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

/** Suporte compartilhado: o `vi.mock` de AuthContext le o valor atual deste holder. */
export const authHolder: { current: AuthValue } = { current: makeAuth() };

export function setAuth(overrides: Partial<AuthValue> = {}): AuthValue {
  authHolder.current = makeAuth(overrides);
  return authHolder.current;
}
