import { GameSettings, Question, Source, TrackDetails } from '../types/game';
import { OnlineMatchPlayer, OnlineQueueType } from '../types/online';
import { GameState, PlayerState, RoundRecord } from './gameReducer';

/** Dados necessarios para iniciar uma partida (gerados em App apos carregar as musicas). */
export interface GameSession {
  source: Source;
  /** Nome exibido (em "Surpreenda-me"/decadas e o nome real da lista usada). */
  label: string;
  image?: string;
  settings: GameSettings;
  questions: Question[];
  spares: Question[];
}

export interface OnlineMatchSummaryMeta {
  matchId: string;
  code: string;
  playlist: OnlineQueueType;
  isRanked: boolean;
  selfActorKey: string;
  hostActorKey?: string;
  players: OnlineMatchPlayer[];
  matchesPlayedAfter: number;
}

export interface GameSummary {
  session: GameSession;
  players: PlayerState[];
  history: RoundRecord[];
  perfect: boolean;
  perfectBonus: number;
  /** `null` quando for partida solo ou empate. */
  winnerId: number | null;
  totalQuestions: number;
  /** Album/ano por id de faixa (pode estar vazio se a API falhar). */
  details: Record<string, TrackDetails>;
  /** Preenchido quando a partida foi online (Matchmaking Regional ou Sala). */
  online?: OnlineMatchSummaryMeta;
}

export function buildSummary(
  state: GameState,
  session: GameSession,
  details: Record<string, TrackDetails> = {}
): GameSummary {
  let winnerId: number | null = null;

  if (state.players.length > 1) {
    const [a, b] = state.players;
    if (a.score !== b.score) winnerId = a.score > b.score ? a.id : b.id;
  }

  return {
    session,
    players: state.players,
    history: state.history,
    perfect: state.perfect,
    perfectBonus: state.perfectBonus,
    winnerId,
    totalQuestions: state.history.length,
    details,
  };
}
