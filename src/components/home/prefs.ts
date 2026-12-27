import { Difficulty, GameMode, Multiplayer, SnippetStart, Source } from '../../types/game';
import { OnlineQueueType, RANKED_PLAYLISTS, RankedPlaylist, RegionId, RoomSettings } from '../../types/online';
import { multiplayerAllowed } from '../../game/rules';

export type OnlineTab = 'casual' | 'ranked' | 'friends';
export type RankedMode = 'classic' | 'artist' | 'year' | 'marathon';
export const CASUAL_PLAYER_OPTIONS = [2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
/** Modos que a sala online aceita. Sobrevivência e trechos ficam só no solo. */
export const ROOM_MODES: GameMode[] = ['classic', 'artist', 'year', 'marathon'];

/** Preferencias da Home persistidas em localStorage (formato estavel entre versoes da interface). */
export interface StoredPrefs {
  arena: 'local' | 'online';
  onlineQueue: OnlineQueueType;
  onlineTab: OnlineTab;
  casualMaxPlayers: number;
  rankedMode: RankedMode;
  /** Fila ranqueada usada na busca e ao criar sala ranqueada. */
  rankedPlaylist: RankedPlaylist;
  regions: RegionId[];
  mode: GameMode;
  difficulty: Difficulty;
  questionsCount: number;
  /** Duracao escolhida da maratona, em segundos. */
  marathonSeconds: MarathonSeconds;
  multiplayer: Multiplayer;
  names: [string, string];
  /** Ajustes da partida. O padrão deixa o jogo como sempre foi. */
  powerUps: boolean;
  hideCover: boolean;
  choices: 3 | 4 | 5;
  snippetStart: SnippetStart;
  /** Versão dos ajustes salvos: ao subir, as pré-configurações novas voltam a valer uma vez. */
  settingsV: number;
}

export const SNIPPET_STARTS: SnippetStart[] = ['chorus', 'start', 'random'];
export const CHOICE_OPTIONS = [3, 4, 5] as const;
/** Pré-configurações: Fácil, 10 questões, 4 alternativas, power-ups desligados e trecho no refrão. */
export const SETTINGS_VERSION = 4;

export const PREFS_KEY = 'tuneapp.prefs.v2';
export const QUESTION_OPTIONS = [5, 10, 15];
export const MARATHON_SECOND_OPTIONS = [60, 90, 120, 180] as const;
export type MarathonSeconds = (typeof MARATHON_SECOND_OPTIONS)[number];

const RANKED_MODES: RankedMode[] = ['classic', 'artist', 'year', 'marathon'];

export function roomModeOf(mode: GameMode): GameMode {
  return ROOM_MODES.includes(mode) ? mode : 'classic';
}

export function surpriseSource(name: string): Source {
  return { id: 'random', type: 'random', name, emoji: '🎲' };
}

/** Última fonte jogável; no modo Artista, fonte de artista cai para Surpreenda-me. */
export function resolveQuickSource(mode: GameMode, recents: Source[], surprise: Source): Source {
  const last = recents.find((source) => !(mode === 'artist' && source.type === 'artist'));
  return last ?? surprise;
}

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

/** Ajustes do modo solo que a sala online também respeita (só entra o que muda o padrão). */
export function roomSettingsFromPrefs(prefs: StoredPrefs): RoomSettings {
  return {
    ...(prefs.choices !== 4 ? { choices: prefs.choices } : {}),
    ...(prefs.mode === 'marathon' ? { marathonSeconds: prefs.marathonSeconds } : {}),
  };
}

export function loadPrefs(defaultRegion: RegionId): StoredPrefs {
  const fallback: StoredPrefs = {
    arena: 'local',
    onlineQueue: 'duel_1v1',
    onlineTab: 'casual',
    casualMaxPlayers: 4,
    rankedMode: 'classic',
    rankedPlaylist: 'duel_1v1',
    regions: [defaultRegion],
    mode: 'classic',
    difficulty: 'easy',
    questionsCount: 10,
    marathonSeconds: 90,
    multiplayer: 'solo',
    names: ['', ''],
    powerUps: false,
    hideCover: false,
    choices: 4,
    snippetStart: 'chorus',
    settingsV: SETTINGS_VERSION,
  };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return fallback;
    const saved = JSON.parse(raw) as Partial<StoredPrefs> & { allowSkip?: unknown; order?: unknown };
    const parsed = { ...fallback, ...saved };
    delete (parsed as { allowSkip?: unknown }).allowSkip;
    delete (parsed as { order?: unknown }).order;
    if (saved.settingsV !== SETTINGS_VERSION) {
      // Primeira vez com as pré-configurações novas: elas passam a ficar selecionadas.
      parsed.difficulty = fallback.difficulty;
      parsed.questionsCount = fallback.questionsCount;
      parsed.choices = fallback.choices;
      parsed.powerUps = fallback.powerUps;
      parsed.snippetStart = fallback.snippetStart;
      parsed.hideCover = fallback.hideCover;
      parsed.settingsV = SETTINGS_VERSION;
    }
    if (parsed.mode === 'complete') parsed.mode = 'classic';
    if (!multiplayerAllowed(parsed.mode, parsed.multiplayer)) parsed.mode = 'classic';
    if (!Array.isArray(parsed.regions) || parsed.regions.length === 0) parsed.regions = [defaultRegion];
    parsed.marathonSeconds = marathonSecondsOf(parsed.marathonSeconds);
    parsed.onlineTab = onlineTabOf(parsed.onlineTab, parsed.onlineQueue);
    parsed.rankedMode = rankedModeOf(parsed.rankedMode);
    if (!RANKED_PLAYLISTS.includes(parsed.rankedPlaylist)) parsed.rankedPlaylist = 'duel_1v1';
    parsed.casualMaxPlayers = casualPlayersOf(parsed.casualMaxPlayers);
    parsed.powerUps = parsed.powerUps === true;
    parsed.hideCover = parsed.hideCover === true;
    parsed.choices = parsed.choices === 3 || parsed.choices === 5 ? parsed.choices : 4;
    if (!SNIPPET_STARTS.includes(parsed.snippetStart)) parsed.snippetStart = 'chorus';
    return parsed;
  } catch {
    return fallback;
  }
}
