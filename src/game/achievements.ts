import type { GameSummary } from './summary';
import type { Progress } from '../storage/progress';
import { levelFromScore } from './scoring';

export interface AchievementContext {
  progress: Progress;
  summary: GameSummary;
}

export interface AchievementDef {
  id: string;
  icon: string;
  check: (ctx: AchievementContext) => boolean;
}

function soloPlayer(ctx: AchievementContext) {
  return ctx.summary.session.settings.multiplayer === 'solo' ? ctx.summary.players[0] : null;
}

/** Os textos ficam em translations: `ach_<id>` (nome) e `ach_<id>_desc` (descricao). */
export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_game', icon: '🎵', check: ({ progress }) => progress.gamesPlayed >= 1 },
  { id: 'combo5', icon: '🔥', check: ({ summary }) => summary.players.some((p) => p.bestCombo >= 5) },
  { id: 'perfect', icon: '💎', check: ({ summary }) => summary.perfect },
  {
    id: 'speedster',
    icon: '⚡',
    check: ({ summary }) => summary.players.some((p) => p.fastestMs !== null && p.fastestMs < 2000),
  },
  {
    id: 'survivor',
    icon: '🛡️',
    check: (ctx) => {
      const p = soloPlayer(ctx);
      return ctx.summary.session.settings.mode === 'survival' && !!p && p.correct >= 20;
    },
  },
  {
    id: 'wordsmith',
    icon: '✍️',
    check: ({ summary }) =>
      summary.session.settings.mode === 'complete' && summary.players.some((p) => p.correct >= 5),
  },
  {
    id: 'detective',
    icon: '🕵️',
    check: ({ summary }) =>
      summary.session.settings.mode === 'snippets' && summary.players.some((p) => p.correct >= 5),
  },
  {
    id: 'hard_hero',
    icon: '🏆',
    check: (ctx) => {
      const p = soloPlayer(ctx);
      return (
        ctx.summary.session.settings.difficulty === 'hard' &&
        !!p &&
        p.answered >= 5 &&
        p.correct / p.answered >= 0.8
      );
    },
  },
  { id: 'duelist', icon: '⚔️', check: ({ progress }) => progress.duelWins >= 1 },
  { id: 'veteran', icon: '🎖️', check: ({ progress }) => progress.gamesPlayed >= 10 },
  { id: 'explorer', icon: '🧭', check: ({ progress }) => progress.sourceTypes.length >= 4 },
  { id: 'versatile', icon: '🎭', check: ({ progress }) => progress.modesPlayed.length >= 5 },
  {
    id: 'score_5000',
    icon: '💯',
    check: (ctx) => {
      const p = soloPlayer(ctx);
      return !!p && p.score >= 5000;
    },
  },
  { id: 'level_5', icon: '⭐', check: ({ progress }) => levelFromScore(progress.totalScore).level >= 5 },
];
