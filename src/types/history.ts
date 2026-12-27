import type { Difficulty, GameMode, QuestionKind, SourceType } from './game';

/** Uma musica (rodada) de uma partida, com tudo o que o jogador quer rever depois. */
export interface HistoryRound {
  /** Posicao da rodada na partida (0-based). */
  index: number;
  trackId: string;
  title: string;
  artist: string;
  album: string;
  cover: string;
  /** Ano de lancamento quando conhecido. */
  year?: number;
  kind: QuestionKind;
  correctAnswer: string;
  /** Resposta do jogador (null = tempo esgotado). */
  answer: string | null;
  correct: boolean;
  timedOut: boolean;
  /** Tempo ate responder (ms). Em tempo esgotado = limitMs. */
  elapsedMs: number;
  /** Tempo maximo da rodada (ms). */
  limitMs: number;
  points: number;
  multiplier: number;
  /** Respostas dos outros jogadores (duelo local / online), na ordem dos jogadores. */
  others?: {
    name: string;
    answer: string | null;
    correct: boolean;
    elapsedMs: number;
    points: number;
  }[];
}

export type HistoryKind = 'solo' | 'local_versus' | 'online';
export const HISTORY_KINDS: HistoryKind[] = ['solo', 'local_versus', 'online'];
export type HistoryResult = 'win' | 'loss' | 'draw';
export const HISTORY_RESULTS: HistoryResult[] = ['win', 'loss', 'draw'];

/** Uma partida concluida. */
export interface HistoryEntry {
  /** Identificador unico gerado no aparelho (tambem usado para deduplicar nuvem x local). */
  id: string;
  /** Epoch ms do fim da partida. */
  playedAt: number;
  kind: HistoryKind;
  mode: GameMode;
  difficulty: Difficulty;
  sourceType: SourceType;
  sourceName: string;
  sourceImage?: string;
  /** Nome do jogador "dono" do historico (solo: jogador 1; online: o proprio usuario). */
  playerName: string;
  score: number;
  correct: number;
  total: number;
  /** 0..100 */
  accuracy: number;
  bestCombo: number;
  fastestMs: number | null;
  /** Media dos tempos de resposta (so respostas dadas). */
  avgMs: number | null;
  /** Soma dos tempos de todas as rodadas (aprox. duracao da partida). */
  durationMs: number;
  /** null em partidas solo. */
  result: HistoryResult | null;
  opponents: string[];
  perfect: boolean;
  online?: {
    matchId: string;
    playlist: string;
    isRanked: boolean;
    placement: number | null;
    mmrBefore: number | null;
    mmrAfter: number | null;
    tierAfter: number | null;
  };
  rounds: HistoryRound[];
}

export interface DayStat {
  /** AAAA-MM-DD (horario local). */
  date: string;
  games: number;
  score: number;
  accuracy: number;
}

export interface GroupStat {
  key: string;
  games: number;
  accuracy: number;
  avgScore: number;
  bestScore: number;
}

export interface ArtistStat {
  name: string;
  plays: number;
  correct: number;
  /** 0..100 */
  accuracy: number;
}

export interface TrackStat {
  trackId: string;
  title: string;
  artist: string;
  cover: string;
  plays: number;
  misses: number;
}

/** Estatisticas calculadas a partir do historico (ver src/game/stats.ts). */
export interface PlayerStats {
  games: number;
  wins: number;
  losses: number;
  draws: number;
  totalScore: number;
  bestScore: number;
  avgScore: number;
  roundsPlayed: number;
  roundsCorrect: number;
  /** 0..100 */
  accuracy: number;
  avgMs: number | null;
  fastestMs: number | null;
  bestCombo: number;
  perfectGames: number;
  timePlayedMs: number;
  /** Dias seguidos jogando (termina hoje ou ontem). */
  streakDays: number;
  /** Ultimos 7 dias (do mais antigo para hoje), mesmo sem partidas. */
  last7Days: DayStat[];
  /** Pontuacao das ultimas 20 partidas, da mais antiga para a mais recente. */
  scoreTrend: { playedAt: number; score: number }[];
  byMode: GroupStat[];
  byDifficulty: GroupStat[];
  byKind: GroupStat[];
  /** Fontes (artista/playlist/genero...) mais jogadas. */
  topSources: { name: string; games: number }[];
  /** Artistas mais ouvidos (por rodadas). */
  topArtists: ArtistStat[];
  /** Artistas com melhor aproveitamento (minimo 3 rodadas). */
  bestArtists: ArtistStat[];
  /** Musicas que mais errou. */
  hardestTracks: TrackStat[];
  /** Aproveitamento por decada de lancamento (ex.: "1990s"). */
  byDecade: { decade: string; plays: number; accuracy: number }[];
  online: { games: number; wins: number; bestPlacement: number | null };
}
