export type GameMode = 'classic' | 'artist' | 'complete' | 'snippets' | 'survival' | 'year' | 'marathon';
export const GAME_MODES: GameMode[] = ['classic', 'artist', 'snippets', 'survival', 'year', 'marathon'];

export type Difficulty = 'easy' | 'medium' | 'hard';
export const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];

export type Multiplayer = 'solo' | 'duel' | 'turns';

/** `dna` = mix gerado a partir do DNA Musical (artistas/generos favoritos) do jogador. */
export type SourceType = 'artist' | 'playlist' | 'genre' | 'chart' | 'decade' | 'random' | 'dna';

export type PowerUpType = 'fifty' | 'skip' | 'time' | 'double';
export const POWER_UP_TYPES: PowerUpType[] = ['fifty', 'skip', 'time', 'double'];

export interface Track {
  id: string;
  title: string;
  preview: string;
  artist: {
    id: string;
    name: string;
  };
  album: {
    id: string;
    title: string;
    cover: string;
  };
  rank: number;
  /** Ano de lançamento, quando o catálogo informa. */
  year?: number;
}

export interface Source {
  id: string;
  type: SourceType;
  name: string;
  image?: string;
  emoji?: string;
  fans?: number;
  tracksCount?: number;
}

export type QuestionKind = 'title' | 'artist' | 'complete' | 'year';

export interface Question {
  id: string;
  track: Track;
  kind: QuestionKind;
  options: string[];
  correctAnswer: string;
}

/** Dados extras da faixa buscados sob demanda (revelacao e resumo final). */
export interface TrackDetails {
  /** Data completa (AAAA-MM-DD) quando disponivel. */
  releaseDate?: string;
  year?: number;
  albumTitle?: string;
  albumCover?: string;
  explicit?: boolean;
}

export interface GameSettings {
  mode: GameMode;
  difficulty: Difficulty;
  questionsCount: number;
  /** Orcamento da maratona em milissegundos. Nos outros modos e ignorado. */
  marathonMs?: number;
  multiplayer: Multiplayer;
  playerNames: string[];
}
