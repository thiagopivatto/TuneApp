import type {
  ArtistStat,
  DayStat,
  GroupStat,
  HistoryEntry,
  HistoryRound,
  PlayerStats,
  TrackStat,
} from '../types/history';

const TOP_LIMIT = 5;
const TREND_LIMIT = 20;
const MIN_ARTIST_PLAYS = 3;
const LAST_DAYS = 7;

function percent(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function roundsOf(entries: HistoryEntry[]): HistoryRound[] {
  return entries.flatMap((entry) => entry.rounds);
}

function accuracyOf(entries: HistoryEntry[]): number {
  const rounds = roundsOf(entries);
  return percent(rounds.filter((r) => r.correct).length, rounds.length);
}

/** AAAA-MM-DD no fuso local. */
function dayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Dia local deslocado em `offset` dias (imune a horario de verao). */
function shiftDay(base: Date, offset: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset);
}

function groupBy<T>(items: T[], keyOf: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const list = groups.get(key);
    if (list) list.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

function groupStats(entries: HistoryEntry[], keyOf: (entry: HistoryEntry) => string): GroupStat[] {
  return [...groupBy(entries, keyOf)]
    .map(([key, group]) => {
      const scores = group.map((e) => e.score);
      return {
        key,
        games: group.length,
        accuracy: accuracyOf(group),
        avgScore: Math.round(sum(scores) / group.length),
        bestScore: Math.max(...scores),
      };
    })
    .sort((a, b) => b.games - a.games);
}

function artistStats(rounds: HistoryRound[]): ArtistStat[] {
  return [...groupBy(rounds, (r) => r.artist)].map(([name, group]) => {
    const correct = group.filter((r) => r.correct).length;
    return { name, plays: group.length, correct, accuracy: percent(correct, group.length) };
  });
}

function trackStats(rounds: HistoryRound[]): TrackStat[] {
  return [...groupBy(rounds, (r) => r.trackId)].map(([trackId, group]) => ({
    trackId,
    title: group[0].title,
    artist: group[0].artist,
    cover: group[0].cover,
    plays: group.length,
    misses: group.filter((r) => !r.correct).length,
  }));
}

function lastDays(entries: HistoryEntry[], today: Date): DayStat[] {
  const byDay = groupBy(entries, (e) => dayKey(new Date(e.playedAt)));
  const days: DayStat[] = [];
  for (let offset = -(LAST_DAYS - 1); offset <= 0; offset += 1) {
    const date = dayKey(shiftDay(today, offset));
    const group = byDay.get(date) ?? [];
    days.push({
      date,
      games: group.length,
      score: sum(group.map((e) => e.score)),
      accuracy: accuracyOf(group),
    });
  }
  return days;
}

/** Dias seguidos jogando, terminando hoje ou ontem (0 se a ultima partida for mais antiga). */
function streakOf(entries: HistoryEntry[], today: Date): number {
  const played = new Set(entries.map((e) => dayKey(new Date(e.playedAt))));
  let offset = played.has(dayKey(today)) ? 0 : -1;
  if (!played.has(dayKey(shiftDay(today, offset)))) return 0;

  let streak = 0;
  while (played.has(dayKey(shiftDay(today, offset)))) {
    streak += 1;
    offset -= 1;
  }
  return streak;
}

/** Calcula as estatisticas do jogador a partir do historico de partidas. */
export function computeStats(entries: HistoryEntry[], now: number = Date.now()): PlayerStats {
  const today = new Date(now);
  const rounds = roundsOf(entries);
  const scores = entries.map((e) => e.score);
  const answered = rounds.filter((r) => !r.timedOut);
  const fastest = entries.map((e) => e.fastestMs).filter((ms): ms is number => ms !== null);
  const onlineGames = entries.filter((e) => e.kind === 'online');
  const placements = onlineGames
    .map((e) => e.online?.placement ?? null)
    .filter((p): p is number => p !== null);

  const decades = groupBy(
    rounds.filter((r) => typeof r.year === 'number'),
    (r) => String(Math.floor((r.year as number) / 10) * 10)
  );

  const artists = artistStats(rounds);

  return {
    games: entries.length,
    wins: entries.filter((e) => e.result === 'win').length,
    losses: entries.filter((e) => e.result === 'loss').length,
    draws: entries.filter((e) => e.result === 'draw').length,
    totalScore: sum(scores),
    bestScore: Math.max(0, ...scores),
    avgScore: entries.length > 0 ? Math.round(sum(scores) / entries.length) : 0,
    roundsPlayed: rounds.length,
    roundsCorrect: rounds.filter((r) => r.correct).length,
    accuracy: accuracyOf(entries),
    avgMs: answered.length > 0 ? Math.round(sum(answered.map((r) => r.elapsedMs)) / answered.length) : null,
    fastestMs: fastest.length > 0 ? Math.min(...fastest) : null,
    bestCombo: Math.max(0, ...entries.map((e) => e.bestCombo)),
    perfectGames: entries.filter((e) => e.perfect).length,
    timePlayedMs: sum(entries.map((e) => e.durationMs)),
    streakDays: streakOf(entries, today),
    last7Days: lastDays(entries, today),
    scoreTrend: [...entries]
      .sort((a, b) => a.playedAt - b.playedAt)
      .slice(-TREND_LIMIT)
      .map((e) => ({ playedAt: e.playedAt, score: e.score })),
    byMode: groupStats(entries, (e) => e.mode),
    byDifficulty: groupStats(entries, (e) => e.difficulty),
    byKind: groupStats(entries, (e) => e.kind),
    topSources: [...groupBy(entries, (e) => e.sourceName)]
      .map(([name, group]) => ({ name, games: group.length }))
      .sort((a, b) => b.games - a.games)
      .slice(0, TOP_LIMIT),
    topArtists: [...artists].sort((a, b) => b.plays - a.plays || b.accuracy - a.accuracy).slice(0, TOP_LIMIT),
    bestArtists: artists
      .filter((a) => a.plays >= MIN_ARTIST_PLAYS)
      .sort((a, b) => b.accuracy - a.accuracy || b.plays - a.plays)
      .slice(0, TOP_LIMIT),
    hardestTracks: trackStats(rounds)
      .filter((t) => t.misses > 0)
      .sort((a, b) => b.misses - a.misses)
      .slice(0, TOP_LIMIT),
    byDecade: [...decades]
      .map(([decade, group]) => ({
        decade: `${decade}s`,
        plays: group.length,
        accuracy: percent(group.filter((r) => r.correct).length, group.length),
      }))
      .sort((a, b) => parseInt(a.decade, 10) - parseInt(b.decade, 10)),
    online: {
      games: onlineGames.length,
      wins: onlineGames.filter((e) => e.result === 'win').length,
      bestPlacement: placements.length > 0 ? Math.min(...placements) : null,
    },
  };
}
