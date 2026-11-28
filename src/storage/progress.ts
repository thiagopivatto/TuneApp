import { Difficulty, GameMode, Source, SourceType } from '../types/game';
import { GameSummary } from '../game/summary';
import { levelFromScore } from '../game/scoring';
import { ACHIEVEMENTS } from '../game/achievements';

const STORAGE_KEY = 'tuneapp.progress.v1';
const MAX_RANKING = 10;
const MAX_RECENTS = 6;

export interface RankEntry {
  score: number;
  mode: GameMode;
  difficulty: Difficulty;
  sourceName: string;
  correct: number;
  total: number;
  date: number;
}

export interface Progress {
  totalScore: number;
  gamesPlayed: number;
  totalCorrect: number;
  totalAnswered: number;
  bestCombo: number;
  fastestMs: number | null;
  perfectGames: number;
  duelWins: number;
  bestScores: Record<string, number>;
  ranking: RankEntry[];
  achievements: string[];
  modesPlayed: GameMode[];
  sourceTypes: SourceType[];
  recents: Source[];
}

export function createEmptyProgress(): Progress {
  return {
    totalScore: 0,
    gamesPlayed: 0,
    totalCorrect: 0,
    totalAnswered: 0,
    bestCombo: 0,
    fastestMs: null,
    perfectGames: 0,
    duelWins: 0,
    bestScores: {},
    ranking: [],
    achievements: [],
    modesPlayed: [],
    sourceTypes: [],
    recents: [],
  };
}

export function bestKey(mode: GameMode, difficulty: Difficulty): string {
  return `${mode}:${difficulty}`;
}

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyProgress();
    const parsed = JSON.parse(raw) as Partial<Progress>;
    return { ...createEmptyProgress(), ...parsed };
  } catch {
    return createEmptyProgress();
  }
}

function saveProgress(progress: Progress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Armazenamento indisponivel (modo privado, cota): o jogo segue sem persistir.
  }
}

export function resetProgress(): Progress {
  const empty = createEmptyProgress();
  saveProgress(empty);
  return empty;
}

export function getRecents(): Source[] {
  return loadProgress().recents;
}

export function addRecent(source: Source): void {
  const progress = loadProgress();
  const key = `${source.type}:${source.id}`;
  // Fontes aleatorias/decadas fazem sentido como atalho, entao tambem entram na lista.
  const recents = [source, ...progress.recents.filter((s) => `${s.type}:${s.id}` !== key)].slice(
    0,
    MAX_RECENTS
  );
  saveProgress({ ...progress, recents });
}

export interface GameRecordResult {
  progress: Progress;
  /** So existe para partidas solo. */
  newRecord: boolean;
  previousBest: number;
  /** Posicao (1..10) no ranking local, ou null se nao entrou. */
  rank: number | null;
  newAchievements: string[];
  levelBefore: number;
  levelAfter: number;
}

export function recordGame(summary: GameSummary): GameRecordResult {
  const before = loadProgress();
  const { settings } = summary.session;
  const solo = settings.multiplayer === 'solo';
  const player = summary.players[0];
  const next: Progress = { ...before };

  next.gamesPlayed += 1;
  if (!next.modesPlayed.includes(settings.mode)) next.modesPlayed = [...next.modesPlayed, settings.mode];
  const sourceType = summary.session.source.type;
  if (!next.sourceTypes.includes(sourceType)) next.sourceTypes = [...next.sourceTypes, sourceType];

  for (const p of summary.players) {
    next.bestCombo = Math.max(next.bestCombo, p.bestCombo);
    if (p.fastestMs !== null && (next.fastestMs === null || p.fastestMs < next.fastestMs)) {
      next.fastestMs = p.fastestMs;
    }
  }

  if (summary.winnerId !== null && !solo) next.duelWins += 1;

  let newRecord = false;
  let rank: number | null = null;
  const key = bestKey(settings.mode, settings.difficulty);
  const previousBest = before.bestScores[key] ?? 0;

  if (solo) {
    next.totalScore += player.score;
    next.totalCorrect += player.correct;
    next.totalAnswered += player.answered;
    if (summary.perfect) next.perfectGames += 1;

    if (player.score > previousBest) {
      newRecord = player.score > 0;
      next.bestScores = { ...before.bestScores, [key]: player.score };
    }

    const entry: RankEntry = {
      score: player.score,
      mode: settings.mode,
      difficulty: settings.difficulty,
      sourceName: summary.session.label,
      correct: player.correct,
      total: player.answered,
      date: Date.now(),
    };
    const sorted = [...before.ranking, entry].sort((a, b) => b.score - a.score || b.date - a.date);
    const index = sorted.indexOf(entry);
    if (player.score > 0 && index >= 0 && index < MAX_RANKING) rank = index + 1;
    next.ranking = sorted.slice(0, MAX_RANKING);
  }

  const unlocked = new Set(next.achievements);
  const newAchievements: string[] = [];
  for (const achievement of ACHIEVEMENTS) {
    if (unlocked.has(achievement.id)) continue;
    if (achievement.check({ progress: next, summary })) {
      unlocked.add(achievement.id);
      newAchievements.push(achievement.id);
    }
  }
  next.achievements = Array.from(unlocked);

  saveProgress(next);

  return {
    progress: next,
    newRecord,
    previousBest,
    rank,
    newAchievements,
    levelBefore: levelFromScore(before.totalScore).level,
    levelAfter: levelFromScore(next.totalScore).level,
  };
}

export type TrackVote = 'like' | 'dislike';

const VOTES_KEY = 'tuneapp.trackVotes.v1';

function readTrackVotes(): Record<string, TrackVote> {
  try {
    const raw = localStorage.getItem(VOTES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, TrackVote>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function loadTrackVote(trackId: string): TrackVote | null {
  const vote = readTrackVotes()[trackId];
  return vote === 'like' || vote === 'dislike' ? vote : null;
}

export function saveTrackVote(trackId: string, vote: TrackVote): void {
  const votes = readTrackVotes();
  votes[trackId] = vote;
  try {
    localStorage.setItem(VOTES_KEY, JSON.stringify(votes));
  } catch {
    // Armazenamento indisponivel: a curtida vale so nesta rodada.
  }
}
