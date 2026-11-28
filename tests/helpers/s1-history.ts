// Fixtures do historico/estatisticas (agente s1): entradas, rodadas e resumos de partidas realistas.
import type { PlayerState, RoundAnswer, RoundRecord } from '../../src/game/gameReducer';
import type { GameSummary } from '../../src/game/summary';
import type { GameSettings, Question, QuestionKind } from '../../src/types/game';
import type { OnlineMatchPlayer } from '../../src/types/online';
import type { HistoryEntry, HistoryRound } from '../../src/types/history';

export function makeRound(overrides: Partial<HistoryRound> = {}): HistoryRound {
  return {
    index: 0,
    trackId: 't1',
    title: 'Faixa 1',
    artist: 'Artista A',
    album: 'Album A',
    cover: 'cover.jpg',
    year: 1995,
    kind: 'title',
    correctAnswer: 'Faixa 1',
    answer: 'Faixa 1',
    correct: true,
    timedOut: false,
    elapsedMs: 4000,
    limitMs: 15000,
    points: 100,
    multiplier: 1,
    ...overrides,
  };
}

export function makeEntry(overrides: Partial<HistoryEntry> = {}): HistoryEntry {
  return {
    id: 'e1',
    playedAt: new Date(2026, 10, 27, 12, 0, 0).getTime(),
    kind: 'solo',
    mode: 'classic',
    difficulty: 'medium',
    sourceType: 'artist',
    sourceName: 'Queen',
    playerName: 'Ana',
    score: 500,
    correct: 1,
    total: 1,
    accuracy: 100,
    bestCombo: 1,
    fastestMs: 4000,
    avgMs: 4000,
    durationMs: 4000,
    result: null,
    opponents: [],
    perfect: false,
    rounds: [makeRound()],
    ...overrides,
  };
}

export function makeQuestion(n: number, kind: QuestionKind = 'title', artist = `Artista ${n}`): Question {
  return {
    id: `q${n}`,
    kind,
    options: [`Faixa ${n}`, 'Outra', 'Mais uma', 'Ultima'],
    correctAnswer: `Faixa ${n}`,
    track: {
      id: `t${n}`,
      title: `Faixa ${n}`,
      preview: `https://cdn/preview${n}.mp3`,
      artist: { id: `a${n}`, name: artist },
      album: { id: `al${n}`, title: `Album Deezer ${n}`, cover: `https://cdn/cover${n}.jpg` },
      rank: 1000 * n,
    },
  };
}

export function makeAnswer(playerId: number, overrides: Partial<RoundAnswer> = {}): RoundAnswer {
  return {
    playerId,
    answer: 'Faixa 1',
    correct: true,
    timedOut: false,
    points: 120,
    multiplier: 1.2,
    timeLeftMs: 11000,
    elapsedMs: 4000,
    ...overrides,
  };
}

export function makePlayer(id: number, overrides: Partial<PlayerState> = {}): PlayerState {
  return {
    id,
    name: `Jogador ${id + 1}`,
    score: 0,
    combo: 0,
    bestCombo: 0,
    correct: 0,
    wrong: 0,
    answered: 0,
    lives: 0,
    powerUps: { fifty: 0, skip: 0, time: 0, double: 0 },
    doubleNext: false,
    fastestMs: null,
    ...overrides,
  };
}

export function makeSettings(overrides: Partial<GameSettings> = {}): GameSettings {
  return {
    mode: 'classic',
    difficulty: 'medium',
    questionsCount: 3,
    multiplayer: 'solo',
    playerNames: ['Jogador 1'],
    ...overrides,
  };
}

export function makeOnlinePlayer(actorKey: string, overrides: Partial<OnlineMatchPlayer> = {}): OnlineMatchPlayer {
  return {
    actorKey,
    userId: null,
    displayName: actorKey,
    avatarUrl: '🎧',
    titleId: 'rookie_listener',
    team: 0,
    mmrBefore: 600,
    mmrAfter: null,
    tierBefore: 0,
    tierAfter: null,
    divBefore: 0,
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

function baseSummary(settings: GameSettings, players: PlayerState[], history: RoundRecord[]): GameSummary {
  return {
    session: {
      source: { id: 's1', type: 'artist', name: 'Queen', image: 'queen.jpg' },
      label: 'Queen (mix)',
      image: 'label.jpg',
      settings,
      questions: history.map((h) => h.question),
      spares: [],
    },
    players,
    history,
    perfect: false,
    perfectBonus: 0,
    winnerId: null,
    totalQuestions: history.length,
    details: {},
  };
}

/** Solo: 3 rodadas (acerto rapido, erro, tempo esgotado). */
export function makeSoloSummary(): GameSummary {
  const history: RoundRecord[] = [
    { question: makeQuestion(1), answers: [makeAnswer(0, { elapsedMs: 4000, timeLeftMs: 11000 })] },
    {
      question: makeQuestion(2, 'artist'),
      answers: [makeAnswer(0, { answer: 'Errada', correct: false, points: 0, multiplier: 1, elapsedMs: 8000, timeLeftMs: 7000 })],
    },
    {
      question: makeQuestion(3),
      answers: [makeAnswer(0, { answer: null, correct: false, timedOut: true, points: 0, multiplier: 1, elapsedMs: 15000, timeLeftMs: 0 })],
    },
  ];
  const player = makePlayer(0, {
    name: 'Ana',
    score: 120,
    combo: 0,
    bestCombo: 1,
    correct: 1,
    wrong: 2,
    answered: 3,
    fastestMs: 4000,
  });
  return {
    ...baseSummary(makeSettings({ playerNames: ['Ana'] }), [player], history),
    details: { t1: { year: 1975, albumTitle: 'A Night at the Opera' } },
  };
}

/** Duelo local: Ana (0) x Bia (1); Bia vence. */
export function makeVersusSummary(winnerId: number | null = 1): GameSummary {
  const history: RoundRecord[] = [
    {
      question: makeQuestion(1),
      answers: [
        makeAnswer(0, { answer: 'Errada', correct: false, points: 0, multiplier: 1, elapsedMs: 5000, timeLeftMs: 10000 }),
        makeAnswer(1, { elapsedMs: 7000, timeLeftMs: 8000, points: 90 }),
      ],
    },
    {
      question: makeQuestion(2),
      answers: [makeAnswer(0, { elapsedMs: 3000, timeLeftMs: 12000 })],
    },
  ];
  const players = [
    makePlayer(0, { name: 'Ana', score: 120, bestCombo: 1, correct: 1, wrong: 1, answered: 2, fastestMs: 3000 }),
    makePlayer(1, { name: 'Bia', score: 90, bestCombo: 1, correct: 1, wrong: 0, answered: 1, fastestMs: 7000 }),
  ];
  const summary = baseSummary(makeSettings({ multiplayer: 'duel', playerNames: ['Ana', 'Bia'] }), players, history);
  return { ...summary, winnerId };
}

/** Online: tres jogadores (eu = segundo da lista), placements configuraveis. */
export function makeOnlineSummary(placements: (number | null)[] = [2, 1, 3]): GameSummary {
  const onlinePlayers = ['actor:a', 'actor:me', 'actor:c'].map((key, i) =>
    makeOnlinePlayer(key, {
      displayName: `Nome ${i}`,
      placement: placements[i],
      mmrBefore: 800 + i,
      mmrAfter: 820 + i,
      tierAfter: 5 + i,
    })
  );
  const history: RoundRecord[] = [
    {
      question: makeQuestion(1),
      answers: [
        makeAnswer(0, { answer: 'Errada', correct: false, points: 0, multiplier: 1, elapsedMs: 6000, timeLeftMs: 9000 }),
        makeAnswer(1, { elapsedMs: 3500, timeLeftMs: 11500, points: 130 }),
        makeAnswer(2, { elapsedMs: 9000, timeLeftMs: 6000, points: 60 }),
      ],
    },
    // Rodada em que eu (indice 1) nao respondi.
    {
      question: makeQuestion(2),
      answers: [makeAnswer(0, { elapsedMs: 5000, timeLeftMs: 10000 }), makeAnswer(2, { elapsedMs: 12000, timeLeftMs: 3000 })],
    },
  ];
  const players = [
    makePlayer(0, { name: 'Nome 0', score: 120, correct: 1, wrong: 1, answered: 2 }),
    makePlayer(1, { name: 'Nome 1', score: 130, bestCombo: 1, correct: 1, wrong: 1, answered: 2, fastestMs: 3500 }),
    makePlayer(2, { name: 'Nome 2', score: 120, correct: 2, wrong: 0, answered: 2, fastestMs: 9000 }),
  ];
  const summary = baseSummary(makeSettings({ multiplayer: 'duel', playerNames: ['Nome 0', 'Nome 1', 'Nome 2'] }), players, history);
  return {
    ...summary,
    online: {
      matchId: 'match-1',
      code: 'ABCD',
      playlist: 'arena_ffa',
      isRanked: true,
      selfActorKey: 'actor:me',
      players: onlinePlayers,
      matchesPlayedAfter: 7,
    },
  };
}
