// Fixtures e utilitarios de render do grupo g7 (Game, GameOver, rank).
import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { LanguageProvider } from '../../src/context/LanguageContext';
import { VolumeProvider } from '../../src/context/VolumeContext';
import type { GameSettings, Question, QuestionKind, Track, TrackDetails } from '../../src/types/game';
import type { OnlineMatchPlayer } from '../../src/types/online';
import type { GameState, PlayerState, RoundAnswer, RoundRecord } from '../../src/game/gameReducer';
import type { GameSession, GameSummary, OnlineMatchSummaryMeta } from '../../src/game/summary';
import type { GameRecordResult } from '../../src/storage/progress';
import { createEmptyProgress } from '../../src/storage/progress';

/** Renderiza com os providers reais (idioma fixo em ingles para textos estaveis). */
export function renderWithProviders(ui: ReactElement) {
  localStorage.setItem('language', 'en');
  return render(
    <LanguageProvider>
      <VolumeProvider>{ui}</VolumeProvider>
    </LanguageProvider>
  );
}

export function makeTrack(n: number, overrides: Partial<Track> = {}): Track {
  return {
    id: `t${n}`,
    title: `Song ${n}`,
    preview: `https://cdn.test/preview-${n}.mp3`,
    artist: { id: `a${n}`, name: `Artist ${n}` },
    album: { id: `al${n}`, title: `Album ${n}`, cover: `https://cdn.test/cover-${n}.jpg` },
    rank: n,
    ...overrides,
  };
}

/** Pergunta com 4 opcoes; a correta e sempre a primeira (indice 0) para facilitar. */
export function makeQuestion(n: number, kind: QuestionKind = 'title', overrides: Partial<Question> = {}): Question {
  const track = makeTrack(n);
  const correct = kind === 'artist' ? track.artist.name : track.title;
  const options =
    kind === 'complete'
      ? []
      : [correct, `Wrong A${n}`, `Wrong B${n}`, `Wrong C${n}`];
  return { id: `q${n}`, track, kind, options, correctAnswer: correct, ...overrides };
}

export function makeSettings(overrides: Partial<GameSettings> = {}): GameSettings {
  return {
    mode: 'classic',
    difficulty: 'medium',
    questionsCount: 3,
    multiplayer: 'solo',
    playerNames: ['Alice'],
    ...overrides,
  };
}

export function makeSession(overrides: Partial<GameSession> = {}): GameSession {
  const settings = overrides.settings ?? makeSettings();
  return {
    source: { id: 's1', type: 'artist', name: 'Fonte' },
    label: 'Minha Lista',
    settings,
    questions: [makeQuestion(1), makeQuestion(2), makeQuestion(3)],
    spares: [],
    ...overrides,
  };
}

export function makePlayerState(id = 0, overrides: Partial<PlayerState> = {}): PlayerState {
  return {
    id,
    name: id === 0 ? 'Alice' : 'Bob',
    score: 0,
    combo: 0,
    bestCombo: 0,
    correct: 0,
    wrong: 0,
    answered: 0,
    lives: 0,
    powerUps: { fifty: 1, skip: 1, time: 1, double: 1 },
    doubleNext: false,
    fastestMs: null,
    ...overrides,
  };
}

export function makeRoundAnswer(overrides: Partial<RoundAnswer> = {}): RoundAnswer {
  return {
    playerId: 0,
    answer: 'x',
    correct: true,
    timedOut: false,
    points: 250,
    multiplier: 1,
    timeLeftMs: 5000,
    elapsedMs: 5000,
    ...overrides,
  };
}

export function makeRound(question: Question, answers: RoundAnswer[]): RoundRecord {
  return { question, answers };
}

export function makeSummary(overrides: Partial<GameSummary> = {}): GameSummary {
  const session = overrides.session ?? makeSession();
  const history = overrides.history ?? [
    makeRound(session.questions[0], [makeRoundAnswer({ points: 280, elapsedMs: 3210 })]),
    makeRound(session.questions[1], [makeRoundAnswer({ correct: false, points: 0, elapsedMs: 4000 })]),
    makeRound(session.questions[2], [
      makeRoundAnswer({ correct: false, points: 0, timedOut: true, answer: null, elapsedMs: 10000 }),
    ]),
  ];
  return {
    session,
    players: [makePlayerState(0, { score: 1234, correct: 2, answered: 3, bestCombo: 2 })],
    history,
    perfect: false,
    perfectBonus: 0,
    winnerId: null,
    totalQuestions: history.length,
    details: {},
    ...overrides,
  };
}

export function makeRecord(overrides: Partial<GameRecordResult> = {}): GameRecordResult {
  return {
    progress: createEmptyProgress(),
    newRecord: false,
    previousBest: 0,
    rank: null,
    newAchievements: [],
    levelBefore: 1,
    levelAfter: 1,
    ...overrides,
  };
}

export function makeOnlinePlayer(overrides: Partial<OnlineMatchPlayer> = {}): OnlineMatchPlayer {
  return {
    actorKey: 'u:me',
    userId: 'me',
    displayName: 'Eu',
    avatarUrl: '🎸',
    titleId: 'rookie',
    team: 0,
    mmrBefore: 700,
    mmrAfter: 730,
    tierBefore: 11,
    tierAfter: 11,
    divBefore: 2,
    divAfter: 2,
    rewardLevelAfter: 0,
    rewardWinsAfter: 0,
    score: 900,
    combo: 0,
    bestCombo: 3,
    correct: 4,
    fastestMs: 1500,
    placement: 1,
    ready: true,
    level: 1,
    xp: 0,
    ...overrides,
  };
}

export function makeOnlineMeta(overrides: Partial<OnlineMatchSummaryMeta> = {}): OnlineMatchSummaryMeta {
  return {
    matchId: 'm1',
    code: 'ABCD',
    playlist: 'duel_1v1',
    isRanked: true,
    selfActorKey: 'u:me',
    players: [
      makeOnlinePlayer(),
      makeOnlinePlayer({
        actorKey: 'u:rival',
        userId: 'rival',
        displayName: 'Rival',
        placement: 2,
        score: 700,
        correct: 3,
        bestCombo: 2,
        tierBefore: 10,
        tierAfter: 10,
        mmrBefore: 650,
        mmrAfter: 620,
      }),
    ],
    matchesPlayedAfter: 20,
    ...overrides,
  };
}

export function makeDetails(overrides: Partial<TrackDetails> = {}): TrackDetails {
  return { year: 1999, albumTitle: 'Detalhado', albumCover: 'https://cdn.test/det.jpg', ...overrides };
}

/** Estado minimo de jogo (para montar GameSummary a partir de buildSummary quando preciso). */
export function makeGameState(overrides: Partial<GameState> = {}): GameState {
  const settings = overrides.settings ?? makeSettings();
  return {
    phase: 'finished',
    settings,
    countdown: 0,
    questions: [],
    spares: [],
    index: 0,
    roundKey: '0',
    skipCount: 0,
    roundLimitMs: 10000,
    marathonLeftMs: 0,
    bonusMs: 0,
    activePlayer: 0,
    players: [makePlayerState(0)],
    answers: [],
    history: [],
    eliminated: [],
    lastResult: null,
    resultSeq: 0,
    perfect: false,
    perfectBonus: 0,
    ...overrides,
  };
}
