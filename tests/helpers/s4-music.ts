// Helpers do grupo s4 (Home / seletor de musicas): mock do servico de musicas e fixtures de fontes.
import { vi } from 'vitest';
import type { GameMode, Source } from '../../src/types/game';
import type { LoadedSource } from '../../src/services/music';

/** Funcoes de rede do servico de musicas que os componentes da Home usam. */
export const musicMock = {
  searchArtists: vi.fn<(query: string) => Promise<Source[]>>(),
  searchPlaylists: vi.fn<(query: string) => Promise<Source[]>>(),
  getGenres: vi.fn<() => Promise<Source[]>>(),
  getTrendingArtists: vi.fn<() => Promise<Source[]>>(),
  getTrendingPlaylists: vi.fn<() => Promise<Source[]>>(),
  getTracksForSource: vi.fn<(source: Source, mode: GameMode) => Promise<LoadedSource>>(),
};

/** Limpa os mocks e devolve respostas padrao (listas pequenas e validas). */
export function resetMusicMock(): void {
  musicMock.searchArtists.mockReset().mockResolvedValue([artist(1), artist(2)]);
  musicMock.searchPlaylists.mockReset().mockResolvedValue([playlist(1)]);
  musicMock.getGenres.mockReset().mockResolvedValue([genre(1), genre(2)]);
  musicMock.getTrendingArtists.mockReset().mockResolvedValue([artist(7)]);
  musicMock.getTrendingPlaylists.mockReset().mockResolvedValue([playlist(8)]);
  musicMock.getTracksForSource.mockReset().mockResolvedValue({
    tracks: [
      {
        id: 't1',
        title: 'Faixa 1',
        preview: 'p1.mp3',
        artist: { id: 'a1', name: 'Artista 1' },
        album: { id: 'al1', title: 'Album', cover: 'c.jpg' },
        rank: 1,
      },
    ],
    label: 'Fonte',
  });
}

/** Fabrica do `vi.mock('.../services/music')`: mantem o modulo real e troca so as chamadas de rede. */
export async function mockMusicModule() {
  const actual = await vi.importActual<typeof import('../../src/services/music')>('../../src/services/music');
  return {
    ...actual,
    searchArtists: (query: string) => musicMock.searchArtists(query),
    searchPlaylists: (query: string) => musicMock.searchPlaylists(query),
    getGenres: () => musicMock.getGenres(),
    getTrendingArtists: () => musicMock.getTrendingArtists(),
    getTrendingPlaylists: () => musicMock.getTrendingPlaylists(),
    getTracksForSource: (source: Source, mode: GameMode) => musicMock.getTracksForSource(source, mode),
  };
}

export const artist = (n: number): Source => ({ id: `a${n}`, type: 'artist', name: `Artista ${n}`, image: `a${n}.jpg` });
export const playlist = (n: number): Source => ({ id: `p${n}`, type: 'playlist', name: `Playlist ${n}` });
export const genre = (n: number): Source => ({ id: `g${n}`, type: 'genre', name: `Genero ${n}` });

export interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

export function defer<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
