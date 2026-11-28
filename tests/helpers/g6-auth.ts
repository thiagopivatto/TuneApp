// Fixture tipada do valor de `useAuth()` para testes de componentes (grupo g6).
import { vi } from 'vitest';
import type { useAuth } from '../../src/context/AuthContext';
import { makeRatings, makeTaste } from './g6-fakeSupabase';

export type AuthValue = ReturnType<typeof useAuth>;

export function makeAuth(overrides: Partial<AuthValue> = {}): AuthValue {
  const guest = { id: 'guest_1', displayName: 'Guest#1234', avatarUrl: '🎧', region: 'SA' as const };
  const base: AuthValue = {
    loading: false,
    isConfigured: true,
    isAuthenticated: false,
    isGuest: true,
    actorKey: guest.id,
    user: null,
    session: null,
    profile: null,
    guest,
    displayName: guest.displayName,
    avatarUrl: guest.avatarUrl,
    titleId: 'rookie_listener',
    region: guest.region,
    ratings: makeRatings(),
    taste: makeTaste('guest'),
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
  };
  return { ...base, ...overrides };
}
