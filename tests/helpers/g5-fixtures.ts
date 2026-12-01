// Fixtures compartilhadas pelos testes do lobby/jogo online (grupo g5).
import { vi } from 'vitest';
import type { useAuth } from '../../src/context/AuthContext';
import type { LastResult } from '../../src/game/gameReducer';
import type { Source } from '../../src/types/game';
import type {
  OnlineMatch,
  OnlineMatchPlayer,
  OnlineRoundPublic,
  OnlineRoundReveal,
} from '../../src/types/online';

export type AuthValue = ReturnType<typeof useAuth>;

/** Fabrica um valor de AuthContext com spies (somente o que o lobby/jogo usa). */
export function makeAuth(overrides: Partial<Record<string, unknown>> = {}): AuthValue {
  return {
    actorKey: 'u:me',
    displayName: 'Eu',
    avatarUrl: '🎧',
    titleId: 'rookie_listener',
    isAuthenticated: true,
    isGuest: false,
    setPresenceActivity: vi.fn(),
    ...overrides,
  } as unknown as AuthValue;
}

export function makePlayer(overrides: Partial<OnlineMatchPlayer> = {}): OnlineMatchPlayer {
  return {
    actorKey: 'u:me',
    userId: 'me',
    displayName: 'Eu',
    avatarUrl: '🎧',
    titleId: 'rookie_listener',
    team: 0,
    mmrBefore: 1000,
    mmrAfter: null,
    tierBefore: 3,
    tierAfter: null,
    divBefore: 1,
    divAfter: null,
    score: 0,
    combo: 0,
    bestCombo: 0,
    correct: 0,
    fastestMs: null,
    placement: null,
    ready: true,
    level: 1,
    xp: 0,
    ...overrides,
  };
}

export function makeSource(overrides: Partial<Source> = {}): Source {
  return { id: 's1', type: 'artist', name: 'Queen', emoji: '👑', ...overrides };
}

export function makeMatch(overrides: Partial<OnlineMatch> = {}): OnlineMatch {
  return {
    id: 'm1',
    code: 'ABC123',
    playlist: 'casual',
    isRanked: false,
    region: 'SA',
    hostActorKey: 'u:me',
    status: 'lobby',
    mode: 'classic',
    difficulty: 'medium',
    questionsCount: 5,
    maxPlayers: 6,
    listed: false,
    themeCandidates: [
      makeSource({ id: 'a', name: 'Queen' }),
      makeSource({ id: 'b', name: 'ABBA', emoji: undefined, image: 'http://img/abba.png' }),
      makeSource({ id: 'c', name: 'Rock', type: 'genre', emoji: undefined }),
    ],
    themeVotes: {},
    selectedSource: null,
    currentRound: 0,
    roundStartedAt: null,
    settings: {},
    ...overrides,
  };
}

export function makeRound(overrides: Partial<OnlineRoundPublic> = {}): OnlineRoundPublic {
  return {
    roundIndex: 0,
    trackId: 't1',
    previewUrl: 'http://preview/1.mp3',
    coverUrl: 'http://cover/1.jpg',
    kind: 'title',
    options: ['Song A', 'Song B', 'Song C', 'Song D'],
    limitMs: 10000,
    ...overrides,
  };
}

export function makeReveal(overrides: Partial<OnlineRoundReveal> = {}): OnlineRoundReveal {
  return {
    roundIndex: 0,
    correctAnswer: 'Song B',
    title: 'Song B',
    artistName: 'Artist X',
    albumTitle: 'Album Y',
    releaseYear: 1999,
    answers: [],
    ...overrides,
  };
}

export function makeLastResult(overrides: Partial<LastResult> = {}): LastResult {
  return {
    id: 1,
    playerId: 0,
    correct: true,
    timedOut: false,
    points: 100,
    multiplier: 2,
    combo: 1,
    reaction: 'reactGood',
    ...overrides,
  };
}

/** Canal Realtime falso: guarda handlers por evento e permite dispara-los. */
export function makeFakeSupabase() {
  const handlers: Record<string, (arg: { payload: unknown }) => void> = {};
  const channel = {
    on: vi.fn((_type: string, filter: { event: string }, cb: (arg: { payload: unknown }) => void) => {
      handlers[filter.event] = cb;
      return channel;
    }),
    subscribe: vi.fn(() => channel),
    send: vi.fn(async () => 'ok'),
  };
  const client = {
    channel: vi.fn(() => channel),
    removeChannel: vi.fn(async () => 'ok'),
  };
  return { client, channel, handlers };
}
