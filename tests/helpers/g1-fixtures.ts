// Fabricas de dados de teste para o grupo g1 (logica de jogo, storage, resumo).
import type { GameSettings, Question, QuestionKind, Source, Track } from '../../src/types/game';
import type { PlayerState } from '../../src/game/gameReducer';
import type { GameSession, GameSummary } from '../../src/game/summary';
import { createEmptyProgress, type Progress } from '../../src/storage/progress';

export function makeTrack(id: string): Track {
  return {
    id,
    title: `Title ${id}`,
    preview: `https://cdn.test/${id}.mp3`,
    artist: { id: `a-${id}`, name: `Artist ${id}` },
    album: { id: `al-${id}`, title: `Album ${id}`, cover: `https://cdn.test/${id}.jpg` },
    rank: 1,
  };
}

export function makeQuestion(id: string, kind: QuestionKind = 'title'): Question {
  return {
    id,
    track: makeTrack(id),
    kind,
    options: [`Title ${id}`, 'Outra A', 'Outra B', 'Outra C'],
    correctAnswer: `Title ${id}`,
  };
}

export function makeQuestions(count: number, prefix = 'q'): Question[] {
  return Array.from({ length: count }, (_, i) => makeQuestion(`${prefix}${i}`));
}

export function makeSettings(overrides: Partial<GameSettings> = {}): GameSettings {
  return {
    mode: 'classic',
    difficulty: 'medium',
    questionsCount: 10,
    multiplayer: 'solo',
    playerNames: ['Alice'],
    ...overrides,
  };
}

export function makeSource(overrides: Partial<Source> = {}): Source {
  return { id: '1', type: 'artist', name: 'Fonte', ...overrides };
}

export function makePlayer(overrides: Partial<PlayerState> = {}): PlayerState {
  return {
    id: 0,
    name: 'Alice',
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

export function makeSession(overrides: Partial<GameSession> = {}): GameSession {
  return {
    source: makeSource(),
    label: 'Minha lista',
    settings: makeSettings(),
    questions: [],
    spares: [],
    ...overrides,
  };
}

export function makeSummary(
  overrides: Partial<Omit<GameSummary, 'session'>> & { session?: Partial<GameSession> } = {}
): GameSummary {
  const { session, ...rest } = overrides;
  return {
    session: makeSession(session),
    players: [makePlayer()],
    history: [],
    perfect: false,
    perfectBonus: 0,
    winnerId: null,
    totalQuestions: 0,
    details: {},
    ...rest,
  };
}

export function makeProgress(overrides: Partial<Progress> = {}): Progress {
  return { ...createEmptyProgress(), ...overrides };
}
