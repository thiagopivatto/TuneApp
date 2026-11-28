import type { GameSummary } from './summary';
import type { RoundAnswer } from './gameReducer';
import type { OnlineMatchPlayer } from '../types/online';
import type { HistoryEntry, HistoryKind, HistoryResult, HistoryRound } from '../types/history';

/** Tempo maximo da rodada para uma resposta (em tempo esgotado o tempo gasto ja e o limite). */
function limitOf(answer: RoundAnswer): number {
  return answer.timedOut ? answer.elapsedMs : answer.elapsedMs + answer.timeLeftMs;
}

function percent(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

function versusResult(winnerId: number | null): HistoryResult {
  if (winnerId === null) return 'draw';
  return winnerId === 0 ? 'win' : 'loss';
}

function onlineResult(players: OnlineMatchPlayer[], self: OnlineMatchPlayer | undefined): HistoryResult {
  const placement = self?.placement ?? null;
  if (placement === null) return 'draw';
  if (placement !== 1) return 'loss';
  // Empate no primeiro lugar: outro jogador tambem terminou em 1o.
  return players.filter((p) => p.placement === 1).length > 1 ? 'draw' : 'win';
}

/** Converte o resumo de uma partida concluida em uma entrada de historico (pura, exceto o random do id). */
export function buildHistoryEntry(summary: GameSummary, now: number = Date.now()): HistoryEntry {
  const { session, online } = summary;
  const { settings } = session;

  const kind: HistoryKind = online
    ? 'online'
    : settings.multiplayer !== 'solo'
      ? 'local_versus'
      : 'solo';

  // Dono do historico: jogador 1 (solo/versus local) ou o proprio usuario (online).
  const foundIndex = online ? online.players.findIndex((p) => p.actorKey === online.selfActorKey) : 0;
  const ownerIndex = Math.max(0, foundIndex);
  const self: OnlineMatchPlayer | undefined = online?.players[ownerIndex];
  const player = summary.players[ownerIndex] ?? summary.players[0];

  const rounds: HistoryRound[] = summary.history.map((record, index) => {
    const { track } = record.question;
    const details = summary.details[track.id];
    const own = record.answers.find((a) => a.playerId === ownerIndex);
    // Sem resposta do dono (ex.: online sem resposta): tempo esgotado.
    const elapsedMs = own ? own.elapsedMs : Math.max(0, ...record.answers.map(limitOf));

    const round: HistoryRound = {
      index,
      trackId: track.id,
      title: track.title,
      artist: track.artist.name,
      album: details?.albumTitle ?? track.album.title,
      cover: track.album.cover,
      year: details?.year,
      kind: record.question.kind,
      correctAnswer: record.question.correctAnswer,
      answer: own?.answer ?? null,
      correct: own?.correct ?? false,
      timedOut: own?.timedOut ?? true,
      elapsedMs,
      limitMs: own ? limitOf(own) : elapsedMs,
      points: own?.points ?? 0,
      multiplier: own?.multiplier ?? 1,
    };

    if (summary.players.length > 1) {
      round.others = summary.players
        .filter((_, i) => i !== ownerIndex)
        .map((other) => {
          const answer = record.answers.find((a) => a.playerId === other.id);
          return {
            name: other.name,
            answer: answer?.answer ?? null,
            correct: answer?.correct ?? false,
            elapsedMs: answer?.elapsedMs ?? 0,
            points: answer?.points ?? 0,
          };
        });
    }

    return round;
  });

  const given = rounds.filter((r) => !r.timedOut);
  const avgMs = given.length > 0 ? Math.round(given.reduce((sum, r) => sum + r.elapsedMs, 0) / given.length) : null;

  const entry: HistoryEntry = {
    id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    playedAt: now,
    kind,
    mode: settings.mode,
    difficulty: settings.difficulty,
    sourceType: session.source.type,
    sourceName: session.label,
    sourceImage: session.image,
    playerName: player.name,
    score: player.score,
    correct: player.correct,
    total: summary.totalQuestions,
    accuracy: percent(player.correct, player.answered),
    bestCombo: player.bestCombo,
    fastestMs: player.fastestMs,
    avgMs,
    durationMs: rounds.reduce((sum, r) => sum + r.elapsedMs, 0),
    result: online
      ? onlineResult(online.players, self)
      : kind === 'local_versus'
        ? versusResult(summary.winnerId)
        : null,
    opponents: summary.players.filter((_, i) => i !== ownerIndex).map((p) => p.name),
    perfect: summary.perfect,
    rounds,
  };

  if (online) {
    entry.online = {
      matchId: online.matchId,
      playlist: online.playlist,
      isRanked: online.isRanked,
      placement: self?.placement ?? null,
      mmrBefore: self?.mmrBefore ?? null,
      mmrAfter: self?.mmrAfter ?? null,
      tierAfter: self?.tierAfter ?? null,
    };
  }

  return entry;
}
