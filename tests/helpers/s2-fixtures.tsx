// Helpers do agente s2: fixtures de historico/estatisticas e render com idioma fixo.
import type { ReactElement } from 'react';
import { render, type RenderResult } from '@testing-library/react';
import { LanguageProvider, type Language } from '../../src/context/LanguageContext';
import type { HistoryEntry, HistoryRound, PlayerStats } from '../../src/types/history';

export function makeRound(overrides: Partial<HistoryRound> = {}): HistoryRound {
  return {
    index: 0,
    trackId: 't1',
    title: 'Song One',
    artist: 'Artist One',
    album: 'Album One',
    cover: 'https://img/cover1.jpg',
    year: 1999,
    kind: 'title',
    correctAnswer: 'Song One',
    answer: 'Song One',
    correct: true,
    timedOut: false,
    elapsedMs: 3200,
    limitMs: 10000,
    points: 850,
    multiplier: 1,
    ...overrides,
  };
}

export function makeEntry(overrides: Partial<HistoryEntry> = {}): HistoryEntry {
  return {
    id: 'e1',
    playedAt: new Date(2026, 10, 27, 15, 30).getTime(),
    kind: 'solo',
    mode: 'classic',
    difficulty: 'medium',
    sourceType: 'artist',
    sourceName: 'Queen',
    sourceImage: 'https://img/queen.jpg',
    playerName: 'Ana',
    score: 1250,
    correct: 3,
    total: 4,
    accuracy: 75,
    bestCombo: 3,
    fastestMs: 1500,
    avgMs: 3482,
    durationMs: 30000,
    result: null,
    opponents: [],
    perfect: false,
    rounds: [makeRound()],
    ...overrides,
  };
}

export function makeStats(overrides: Partial<PlayerStats> = {}): PlayerStats {
  return {
    games: 12,
    wins: 5,
    losses: 3,
    draws: 1,
    totalScore: 10000,
    bestScore: 2500,
    avgScore: 833.4,
    roundsPlayed: 100,
    roundsCorrect: 72,
    accuracy: 72.4,
    avgMs: 3482,
    fastestMs: 812,
    bestCombo: 9,
    perfectGames: 2,
    timePlayedMs: 3_725_000,
    streakDays: 4,
    last7Days: [
      { date: '2026-11-21', games: 0, score: 0, accuracy: 0 },
      { date: '2026-11-22', games: 2, score: 900, accuracy: 60 },
      { date: '2026-11-23', games: 1, score: 400, accuracy: 50 },
      { date: '2026-11-24', games: 4, score: 3000, accuracy: 80 },
      { date: '2026-11-25', games: 0, score: 0, accuracy: 0 },
      { date: '2026-11-26', games: 3, score: 2000, accuracy: 70 },
      { date: '2026-11-27', games: 2, score: 1500, accuracy: 75 },
    ],
    scoreTrend: [
      { playedAt: 1, score: 500 },
      { playedAt: 2, score: 1000 },
      { playedAt: 3, score: 750 },
    ],
    byMode: [
      { key: 'classic', games: 8, accuracy: 80, avgScore: 900, bestScore: 2500 },
      { key: 'artist', games: 4, accuracy: 55.5, avgScore: 700, bestScore: 1200 },
    ],
    byDifficulty: [{ key: 'hard', games: 12, accuracy: 72, avgScore: 833, bestScore: 2500 }],
    byKind: [],
    topSources: [
      { name: 'Queen', games: 6 },
      { name: 'Rock Classics', games: 3 },
    ],
    topArtists: [
      { name: 'Queen', plays: 30, correct: 24, accuracy: 80 },
      { name: 'ABBA', plays: 10, correct: 5, accuracy: 50 },
    ],
    bestArtists: [{ name: 'Queen', plays: 30, correct: 24, accuracy: 80 }],
    hardestTracks: [{ trackId: 'x1', title: 'Hard Song', artist: 'Some Band', cover: 'https://img/hard.jpg', plays: 5, misses: 4 }],
    byDecade: [
      { decade: '1980s', plays: 20, accuracy: 70 },
      { decade: '1990s', plays: 15, accuracy: 90 },
    ],
    online: { games: 3, wins: 2, bestPlacement: 1 },
    ...overrides,
  };
}

/** Render dentro do LanguageProvider com o idioma escolhido (padrao: ingles). */
export function renderLang(ui: ReactElement, language: Language = 'en'): RenderResult {
  localStorage.setItem('language', language);
  return render(ui, { wrapper: LanguageProvider });
}
