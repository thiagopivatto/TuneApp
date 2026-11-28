import { Difficulty, GameMode, Multiplayer } from '../../types/game';
import { OnlineQueueType, RegionId } from '../../types/online';
import { multiplayerAllowed } from '../../game/rules';

export type OnlineTab = 'casual' | 'ranked' | 'friends';
export type RankedMode = 'classic' | 'artist' | 'year' | 'marathon';
export const CASUAL_PLAYER_OPTIONS = [2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

/** Preferencias da Home persistidas em localStorage (formato estavel entre versoes da interface). */
export interface StoredPrefs {
  arena: 'local' | 'online';
  onlineQueue: OnlineQueueType;
  onlineTab: OnlineTab;
  casualMaxPlayers: number;
  rankedMode: RankedMode;
  regions: RegionId[];
  mode: GameMode;
  difficulty: Difficulty;
  questionsCount: number;
  /** Duracao escolhida da maratona, em segundos. */
  marathonSeconds: MarathonSeconds;
  multiplayer: Multiplayer;
  names: [string, string];
}

export const PREFS_KEY = 'tuneapp.prefs.v2';
export const QUESTION_OPTIONS = [5, 10, 15];
export const MARATHON_SECOND_OPTIONS = [60, 90, 120, 180] as const;
export type MarathonSeconds = (typeof MARATHON_SECOND_OPTIONS)[number];

const RANKED_MODES: RankedMode[] = ['classic', 'artist', 'year', 'marathon'];

function onlineTabOf(value: unknown, queue: OnlineQueueType): OnlineTab {
  if (value === 'casual' || value === 'ranked' || value === 'friends') return value;
  if (queue === 'private') return 'friends';
  if (queue === 'duel_1v1') return 'ranked';
  return 'casual';
}

function rankedModeOf(value: unknown): RankedMode {
  return RANKED_MODES.includes(value as RankedMode) ? (value as RankedMode) : 'classic';
}

function casualPlayersOf(value: unknown): number {
  const n = Number(value);
  return n >= 2 && n <= 10 ? Math.round(n) : 4;
}

function marathonSecondsOf(value: unknown): MarathonSeconds {
  return MARATHON_SECOND_OPTIONS.includes(value as MarathonSeconds) ? (value as MarathonSeconds) : 90;
}

export function loadPrefs(defaultRegion: RegionId): StoredPrefs {
  const fallback: StoredPrefs = {
    arena: 'local',
    onlineQueue: 'duel_1v1',
    onlineTab: 'ranked',
    casualMaxPlayers: 4,
    rankedMode: 'classic',
    regions: [defaultRegion],
    mode: 'classic',
    difficulty: 'medium',
    questionsCount: 10,
    marathonSeconds: 90,
    multiplayer: 'solo',
    names: ['', ''],
  };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return fallback;
    const parsed = { ...fallback, ...(JSON.parse(raw) as Partial<StoredPrefs>) };
    if (parsed.mode === 'complete') parsed.mode = 'classic';
    if (!multiplayerAllowed(parsed.mode, parsed.multiplayer)) parsed.mode = 'classic';
    if (!Array.isArray(parsed.regions) || parsed.regions.length === 0) parsed.regions = [defaultRegion];
    parsed.marathonSeconds = marathonSecondsOf(parsed.marathonSeconds);
    parsed.onlineTab = onlineTabOf(parsed.onlineTab, parsed.onlineQueue);
    parsed.rankedMode = rankedModeOf(parsed.rankedMode);
    parsed.casualMaxPlayers = casualPlayersOf(parsed.casualMaxPlayers);
    return parsed;
  } catch {
    return fallback;
  }
}
