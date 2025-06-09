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
}

export interface Genre {
  id: string;
  name: string;
  picture: string;
  subgenres?: Genre[];
}

export interface Artist {
  id: string;
  name: string;
  image?: string;
  picture?: string;
  picture_medium?: string;
  nbFans?: number;
}

export interface Album {
  id: string;
  title: string;
  cover: string;
}

export interface Playlist {
  id: string;
  title: string;
  picture: string;
  nbTracks: number;
  description?: string;
}

export type GameType = 'artist' | 'playlist' | 'genre' | 'track';

export enum Difficulty {
  Easy = 'easy',
  Medium = 'medium',
  Hard = 'hard'
}

export enum GameMode {
  SinglePlayer = 'SinglePlayer'
}

export interface SearchItem {
  id: string;
  name: string;
  type: 'artist' | 'playlist';
  image?: string;
  fans?: number;
  tracksCount?: number;
}

export interface Question {
  track: Track;
  options: string[];
  correctAnswer: string;
  answered: boolean;
  isCorrect: boolean;
  selectedAnswer?: string;
  startTime: number;
  endTime: number;
  timeLeft: number;
  responseTime?: number;
}

export interface GameState {
  source: SearchItem;
  questions: Question[];
  currentQuestion: number;
  score: number;
  isPlaying: boolean;
  isLoading: boolean;
  countdownActive: boolean;
  gameStarted: boolean;
  gameOver: boolean;
}

export interface GameStats {
  score: number;
  correctAnswers: number;
  averageTime: number;
  stars: number;
  bestStreak: number;
  totalTime: number;
}

export interface SearchResult {
  type: GameType;
  items: (Genre | Playlist | Artist)[];
}

export interface SpotifyAuthResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

export interface GameSettings {
  difficulty: Difficulty;
  mode: GameMode;
  questionsCount: number;
  timeLimit: number;
} 