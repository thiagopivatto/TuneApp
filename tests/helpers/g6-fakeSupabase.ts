// Cliente Supabase falso (hermetico) e fixtures para os testes do grupo g6 (AuthContext).
import { vi } from 'vitest';
import type { Session, User } from '@supabase/supabase-js';
import type { MusicTaste, PlayerRating, RankedPlaylist, UserProfile } from '../../src/types/online';

type AnyHandler = (arg: unknown) => void;

export interface FakeChannel {
  handlers: { type: string; filter: { event: string }; cb: AnyHandler }[];
  presence: Record<string, unknown[]>;
  subscribeCb: ((status: string) => unknown) | null;
  on: ReturnType<typeof vi.fn>;
  subscribe: ReturnType<typeof vi.fn>;
  track: ReturnType<typeof vi.fn>;
  send: ReturnType<typeof vi.fn>;
  presenceState: ReturnType<typeof vi.fn>;
  /** Dispara o handler registrado para (tipo, evento). */
  emit(type: string, event: string, arg?: unknown): void;
}

export function createFakeChannel(): FakeChannel {
  const channel: FakeChannel = {
    handlers: [],
    presence: {},
    subscribeCb: null,
    on: vi.fn(),
    subscribe: vi.fn(),
    track: vi.fn(async () => 'ok'),
    send: vi.fn(async () => 'ok'),
    presenceState: vi.fn(() => channel.presence),
    emit(type, event, arg) {
      const found = channel.handlers.find((h) => h.type === type && h.filter.event === event);
      if (!found) throw new Error(`handler nao registrado: ${type}/${event}`);
      found.cb(arg);
    },
  };
  channel.on.mockImplementation((type: string, filter: { event: string }, cb: AnyHandler) => {
    channel.handlers.push({ type, filter, cb });
    return channel;
  });
  channel.subscribe.mockImplementation((cb: (status: string) => unknown) => {
    channel.subscribeCb = cb;
    return channel;
  });
  return channel;
}

export function createFakeSupabase() {
  let authCb: ((event: string, session: Session | null) => void) | null = null;
  const unsubscribe = vi.fn();
  const channels: FakeChannel[] = [];
  const state: { session: Session | null; taken: unknown } = { session: null, taken: null };

  const builder = {
    select: vi.fn(),
    ilike: vi.fn(),
    maybeSingle: vi.fn(async () => ({ data: state.taken, error: null })),
  };
  builder.select.mockImplementation(() => builder);
  builder.ilike.mockImplementation(() => builder);

  const client = {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: state.session } })),
      onAuthStateChange: vi.fn((cb: (event: string, session: Session | null) => void) => {
        authCb = cb;
        return { data: { subscription: { unsubscribe } } };
      }),
      signUp: vi.fn(async (_args: unknown) => ({ data: { user: null as User | null }, error: null as { message: string } | null })),
      signInWithPassword: vi.fn(async (_args: unknown) => ({ error: null as { message: string } | null })),
      signInWithOAuth: vi.fn(async (_args: unknown) => ({ error: null as { message: string } | null })),
      linkIdentity: vi.fn(async () => ({ error: null })),
      signOut: vi.fn(async () => ({ error: null })),
      updateUser: vi.fn(async () => ({ error: null })),
    },
    from: vi.fn((_table: string) => builder),
    rpc: vi.fn(async () => ({ data: null, error: null })),
    channel: vi.fn((_name: string, _opts?: unknown) => {
      const c = createFakeChannel();
      channels.push(c);
      return c;
    }),
    removeChannel: vi.fn(async () => 'ok'),
  };

  return {
    client,
    builder,
    channels,
    state,
    unsubscribe,
    emitAuth(event: string, session: Session | null) {
      if (!authCb) throw new Error('onAuthStateChange nao registrado');
      authCb(event, session);
    },
  };
}

export type FakeSupabase = ReturnType<typeof createFakeSupabase>;

/** Estado compartilhado lido pelo mock de `src/lib/supabase` (via getters). */
export const supabaseHolder: { configured: boolean; client: FakeSupabase['client'] | null } = {
  configured: false,
  client: null,
};

/* ------------------------------- Fixtures -------------------------------- */

export function makeUser(overrides: Partial<User> = {}): User {
  return { id: 'u1', email: 'u1@tune.app', ...overrides } as unknown as User;
}

export function makeSession(overrides: Record<string, unknown> = {}): Session {
  return { user: makeUser(), provider_token: null, ...overrides } as unknown as Session;
}

export function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: 'u1',
    username: 'rockstar',
    displayName: 'Rock Star',
    friendCode: 'ABC123',
    avatarUrl: '🎸',
    bannerId: 'b1',
    titleId: 'legend',
    bio: '',
    region: 'EU',
    country: 'DE',
    xp: 0,
    level: 1,
    gamesPlayed: 0,
    wins: 0,
    fastestMs: null,
    bestCombo: 0,
    achievements: [],
    createdAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

export function makeTaste(userId = 'u1', tag = ''): MusicTaste {
  return {
    userId,
    favoriteArtists: [],
    favoriteGenres: [],
    favoriteDecades: tag ? [tag] : [],
    learnedAffinities: [],
    connectedPlatforms: {},
  };
}

export function makeRatings(tag = 0): Record<RankedPlaylist, PlayerRating> {
  const base = (playlist: RankedPlaylist): PlayerRating => ({
    userId: 'u1',
    playlist,
    season: 1,
    mmr: 1000 + tag,
    peakMmr: 1000 + tag,
    sigma: 350,
    matchesPlayed: 0,
    wins: 0,
    losses: 0,
    winStreak: 0,
    tier: 0,
    division: 0,
    seasonRewardLevel: 0,
    seasonRewardWins: 0,
  });
  return { duel_1v1: base('duel_1v1'), doubles_2v2: base('doubles_2v2'), arena_ffa: base('arena_ffa') };
}
