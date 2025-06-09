import { Track, Genre, Artist, SearchItem, Difficulty, GameMode, GameType, Question } from '../types/spotify';
import { shuffle } from 'lodash';
import { API_CONFIG, buildProxyUrl } from '../config/api';

const cache = new Map<string, { data: any; timestamp: number; hits: number }>();
const CACHE_DURATION = {
  SHORT: 5 * 60 * 1000,  // 5 minutes
  MEDIUM: 30 * 60 * 1000,  // 30 minutes
  LONG: 2 * 60 * 60 * 1000  // 2 hours
};

// Helper function to get cache duration based on endpoint and hits
const getCacheDuration = (url: string, hits: number): number => {
  if (url.includes('/genre') || url.includes('/top')) {
    return CACHE_DURATION.LONG; // Cache genres and top lists longer
  }
  if (hits > 5) {
    return CACHE_DURATION.MEDIUM; // Frequently accessed data
  }
  return CACHE_DURATION.SHORT;
};

// Helper function to use CORS proxy with caching and retries
const fetchWithProxy = async (url: string, retryCount = 0): Promise<any> => {
  const cacheEntry = cache.get(url);
  
  // Check cache with dynamic duration
  if (cacheEntry) {
    const duration = getCacheDuration(url, cacheEntry.hits);
    if (Date.now() - cacheEntry.timestamp < duration) {
      cache.set(url, { ...cacheEntry, hits: cacheEntry.hits + 1 });
      return cacheEntry.data;
    }
  }

  try {
    const proxyUrl = buildProxyUrl(url, retryCount);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), API_CONFIG.TIMEOUT);

    console.log(`Fetching (attempt ${retryCount + 1}):`, proxyUrl);
    const response = await fetch(proxyUrl, { 
      signal: controller.signal,
      headers: {
        'Accept': 'application/json'
      }
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json();
    
    // Check if the response contains an error message from Deezer
    if (data.error) {
      throw new Error(data.error.message || 'API error');
    }

    // Store in cache with hit counter
    cache.set(url, { data, timestamp: Date.now(), hits: 1 });
    
    return data;
  } catch (error) {
    console.error(`Fetch error (attempt ${retryCount + 1}):`, error);

    // Retry with a different proxy if available
    if (retryCount < API_CONFIG.RETRY_ATTEMPTS) {
      console.log(`Retrying with different proxy (attempt ${retryCount + 2})...`);
      await new Promise(resolve => setTimeout(resolve, API_CONFIG.RETRY_DELAY));
      return fetchWithProxy(url, retryCount + 1);
    }

    throw error;
  }
};

// Helper function to sort tracks by popularity
const sortTracksByPopularity = (tracks: any[]): any[] => {
  return tracks.sort((a, b) => (b.rank || 0) - (a.rank || 0));
};

// Helper function to filter tracks by difficulty
const filterTracksByDifficulty = (tracks: Track[], difficulty: Difficulty): Track[] => {
  // Sort tracks by popularity (rank)
  const sortedTracks = [...tracks].sort((a, b) => (b.rank || 0) - (a.rank || 0));
  const totalTracks = sortedTracks.length;

  switch (difficulty) {
    case Difficulty.Easy:
      // Return top 33% most popular tracks
      return sortedTracks.slice(0, Math.floor(totalTracks * 0.33));
    case Difficulty.Hard:
      // Return bottom 33% least popular tracks
      return sortedTracks.slice(Math.floor(totalTracks * 0.67));
    case Difficulty.Medium:
    default:
      // Return all tracks for medium difficulty
      return sortedTracks;
  }
};

// Create questions for a game
export const createQuestions = async (
  type: GameType,
  source: Genre | Artist,
  gameMode: GameMode
): Promise<Question[]> => {
  // Get tracks for the selected source
  const sourceTracks = await getTracks(type, source.id);
  
  // Shuffle and get 10 tracks
  const selectedTracks = shuffle(sourceTracks).slice(0, 10);
  
  // Create questions
  return selectedTracks.map(track => {
    // Get 3 random tracks for wrong answers
    const otherTracks = sourceTracks.filter(t => t.id !== track.id);
    const wrongAnswers = shuffle(otherTracks)
      .slice(0, 3)
      .map(t => t.title);
    
    // Add correct answer and shuffle options
    const correctAnswer = track.title;
    const options = shuffle([...wrongAnswers, correctAnswer]);
    
    return {
      track,
      options,
      correctAnswer,
      answered: false,
      startTime: 0,
      endTime: 0,
      timeLeft: 5000,
      isCorrect: false
    };
  });
};

// Get tracks based on selected item with optimized fetching
export const getTracks = async (type: GameType, id: string): Promise<Track[]> => {
  try {
    let tracks: Track[] = [];
    const usedTrackIds = new Set<string>();

    if (type === 'genre') {
      // For genres, fetch artists and their tracks in parallel
      const artistsResponse = await fetchWithProxy(`${API_CONFIG.DEEZER_API_URL}/genre/${id}/artists`);
      const artists = artistsResponse.data?.slice(0, 3) || []; // Reduced from 5 to 3 artists for faster loading

      const artistTracksPromises = artists.map(artist =>
        fetchWithProxy(`${API_CONFIG.DEEZER_API_URL}/artist/${artist.id}/top?limit=10`)
      );

      const artistTracksResponses = await Promise.all(artistTracksPromises);

      artistTracksResponses.forEach(response => {
        if (response.data) {
          const newTracks = response.data
            .filter((track: any) => track.preview && !usedTrackIds.has(track.id.toString()))
            .map((track: any) => {
              usedTrackIds.add(track.id.toString());
              return {
                id: track.id.toString(),
                title: track.title,
                artist: {
                  id: track.artist.id.toString(),
                  name: track.artist.name
                },
                preview: track.preview,
                album: {
                  id: track.album.id.toString(),
                  title: track.album.title,
                  cover: track.album.cover_medium
                }
              };
            });
          tracks.push(...newTracks);
        }
      });
    } else {
      const endpoint = type === 'playlist' 
        ? `/playlist/${id}/tracks`
        : `/artist/${id}/top`;

      const response = await fetchWithProxy(`${API_CONFIG.DEEZER_API_URL}${endpoint}?limit=25`);
      
      if (response.data) {
        tracks = response.data
          .filter((track: any) => track.preview && !usedTrackIds.has(track.id.toString()))
          .map((track: any) => {
            usedTrackIds.add(track.id.toString());
            return {
              id: track.id.toString(),
              title: track.title,
              artist: {
                id: track.artist.id.toString(),
                name: track.artist.name
              },
              preview: track.preview,
              album: {
                id: track.album.id.toString(),
                title: track.album.title,
                cover: track.album.cover_medium
              }
            };
          });
      }
    }

    if (tracks.length === 0) {
      throw new Error('No tracks found with preview URLs. Please try another selection.');
    }

    return shuffle(tracks).slice(0, 10);
  } catch (error) {
    console.error('Error fetching tracks:', error);
    throw error;
  }
};

// Get top artists by genre
export const getTopArtistsByGenre = async (genreId: string): Promise<SearchItem[]> => {
  try {
    const response = await fetchWithProxy(`${API_CONFIG.DEEZER_API_URL}/genre/${genreId}/artists`);
    if (!response.data) return [];

    return response.data
      .filter((artist: any) => artist.picture_medium) // Only return artists with images
      .map((artist: any) => ({
        id: artist.id.toString(),
        name: artist.name,
        type: 'artist',
        image: artist.picture_medium,
        fans: artist.nb_fan || 0
      }))
      .sort((a, b) => (b.fans || 0) - (a.fans || 0));
  } catch (error) {
    console.error('Error fetching genre artists:', error);
    throw error;
  }
};

// Get similar artists
export const getSimilarArtists = async (artistId: string): Promise<Artist[]> => {
  try {
    const response = await fetchWithProxy(`${API_CONFIG.DEEZER_API_URL}/artist/${artistId}/related`);
    if (!response.data) return [];

    return response.data
      .slice(0, 5)
      .map((artist: any) => ({
        id: artist.id.toString(),
        name: artist.name,
        picture: artist.picture_medium,
        nbFans: artist.nb_fan
      }));
  } catch (error) {
    console.error('Error fetching similar artists:', error);
    return [];
  }
};

// Batch request helper for multiple artists/tracks
const batchRequests = async <T>(
  urls: string[],
  maxBatchSize: number = 3
): Promise<T[]> => {
  const results: T[] = [];
  
  for (let i = 0; i < urls.length; i += maxBatchSize) {
    const batch = urls.slice(i, i + maxBatchSize);
    const batchResults = await Promise.all(
      batch.map(url => fetchWithProxy(url).catch(error => {
        console.error('Batch request error:', error);
        return null;
      }))
    );
    results.push(...batchResults.filter(Boolean));
  }
  
  return results;
};

// Optimized search function with caching and batching
export const searchAll = async (query: string): Promise<SearchItem[]> => {
  if (!query.trim()) return [];

  try {
    // Perform artist and playlist searches in parallel
    const [artistSearch, playlistSearch] = await Promise.all([
      fetchWithProxy(`${API_CONFIG.DEEZER_API_URL}/search/artist?q=${encodeURIComponent(query)}&limit=10`),
      fetchWithProxy(`${API_CONFIG.DEEZER_API_URL}/search/playlist?q=${encodeURIComponent(query)}&limit=10`)
    ]);

    const artists: SearchItem[] = (artistSearch?.data || [])
      .filter((artist: any) => artist && artist.id && artist.name && artist.picture_medium)
      .map((artist: any) => ({
        id: artist.id.toString(),
        name: artist.name,
        type: 'artist',
        image: artist.picture_medium,
        fans: artist.nb_fan || 0
      }));

    const playlists: SearchItem[] = (playlistSearch?.data || [])
      .filter((playlist: any) => playlist && playlist.id && playlist.title && playlist.picture_medium)
      .map((playlist: any) => ({
        id: playlist.id.toString(),
        name: playlist.title,
        type: 'playlist',
        image: playlist.picture_medium,
        tracksCount: playlist.nb_tracks || 0
      }));

    const results = [...artists, ...playlists];
    
    if (results.length === 0) {
      throw new Error('No results found. Try a different search term.');
    }

    // Optimized sorting
    return results.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'artist' ? -1 : 1;
      if (a.type === 'artist' && b.type === 'artist') return (b.fans || 0) - (a.fans || 0);
      return (b.tracksCount || 0) - (a.tracksCount || 0);
    });

  } catch (error) {
    console.error('Search error:', error);
    throw error instanceof Error ? error : new Error('Search failed');
  }
};

// Define genres with emojis
export const GENRES = {
  rock: { id: '152', name: 'Rock', picture: '🎸' },
  metal: { id: '464', name: 'Metal', picture: '🤘' },
  pop: { id: '132', name: 'Pop', picture: '🎵' },
  hiphop: { id: '116', name: 'Hip-Hop', picture: '🎤' },
  electronic: { id: '106', name: 'Electronic', picture: '🎹' },
  jazz: { id: '129', name: 'Jazz', picture: '🎷' },
  latin: { id: '197', name: 'Latin', picture: '💃' },
  classical: { id: '98', name: 'Classical', picture: '🎻' },
  blues: { id: '153', name: 'Blues', picture: '🎸' },
  country: { id: '84', name: 'Country', picture: '🤠' },
  reggae: { id: '144', name: 'Reggae', picture: '🌴' },
  folk: { id: '466', name: 'Folk', picture: '🪕' },
  rnb: { id: '165', name: 'R&B', picture: '🎵' },
  soul: { id: '169', name: 'Soul', picture: '🎤' },
  punk: { id: '155', name: 'Punk', picture: '🤘' }
} as const;

// Utility function to shuffle an array
const shuffleArray = <T>(array: T[]): T[] => {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
};

// Get top genres
export const getTopGenres = async (): Promise<Genre[]> => {
  try {
    const response = await fetchWithProxy(`${API_CONFIG.DEEZER_API_URL}/genre`);
    if (!response.data) return [];

    return response.data
      .filter((genre: any) => genre.picture_medium) // Only return genres with images
      .map((genre: any) => ({
        id: genre.id.toString(),
        name: genre.name,
        image: genre.picture_medium
      }));
  } catch (error) {
    console.error('Error fetching top genres:', error);
    throw error;
  }
};

// Get artist's top tracks
const getArtistTopTracks = async (artistId: string): Promise<Track[]> => {
  try {
    const response = await fetchWithProxy(`${API_CONFIG.DEEZER_API_URL}/artist/${artistId}/top?limit=100`);
    if (!response.data) return [];

    return response.data.map((track: any) => ({
      id: track.id.toString(),
      title: track.title,
      preview: track.preview,
      artist: {
        id: track.artist.id.toString(),
        name: track.artist.name,
        image: track.artist.picture_medium
      },
      album: {
        id: track.album.id.toString(),
        title: track.album.title,
        cover: track.album.cover_medium
      },
      popularity: track.rank || 0
    }));
  } catch (error) {
    console.error('Error fetching artist top tracks:', error);
    throw error;
  }
};

// Get playlist tracks
const getPlaylistTracks = async (playlistId: string): Promise<Track[]> => {
  try {
    const response = await fetchWithProxy(`${API_CONFIG.DEEZER_API_URL}/playlist/${playlistId}/tracks?limit=100`);
    if (!response.data) return [];

    return response.data.map((item: any) => {
      const track = item.track || item;
      return {
        id: track.id.toString(),
        title: track.title,
        preview: track.preview,
        artist: {
          id: track.artist.id.toString(),
          name: track.artist.name
        },
        album: {
          id: track.album.id.toString(),
          title: track.album.title,
          cover: track.album.cover_medium
        },
        popularity: track.rank || 0
      };
    });
  } catch (error) {
    console.error('Error fetching playlist tracks:', error);
    throw error;
  }
};

// Get genre tracks
const getGenreTracks = async (genreId: string): Promise<Track[]> => {
  try {
    const response = await fetchWithProxy(`${API_CONFIG.DEEZER_API_URL}/genre/${genreId}/tracks?limit=100`);
    if (!response.data) return [];

    return response.data.map((track: any) => ({
      id: track.id.toString(),
      title: track.title,
      preview: track.preview,
      artist: {
        id: track.artist.id.toString(),
        name: track.artist.name
      },
      album: {
        id: track.album.id.toString(),
        title: track.album.title,
        cover: track.album.cover_medium
      },
      popularity: track.rank || 0
    }));
  } catch (error) {
    console.error('Error fetching genre tracks:', error);
    throw error;
  }
};

const DEEZER_API = 'https://api.deezer.com';
const CORS_PROXIES = [
  'https://api.allorigins.win/raw?url=',
  'https://corsproxy.io/?',
  'https://cors-anywhere.herokuapp.com/'
];

// Fetch with retry logic and CORS proxy
const fetchWithRetry = async (url: string, retries = 3): Promise<any> => {
  let lastError;
  for (let i = 0; i < retries; i++) {
    for (const proxy of CORS_PROXIES) {
      try {
        const proxyUrl = `${proxy}${encodeURIComponent(url)}`;
        const response = await fetch(proxyUrl);
        if (!response.ok) continue;
        return await response.json();
      } catch (error) {
        lastError = error;
        continue;
      }
    }
    // If all proxies failed, wait before retrying
    await new Promise(resolve => setTimeout(resolve, 1000 * (i + 1)));
  }
  throw lastError;
};

// Optimized getTracksForGame function with batching
export const getTracksForGame = async (item: SearchItem, difficulty: Difficulty): Promise<Track[]> => {
  try {
    const tracksMap = new Map<string, Track>();
    
    // Get initial tracks
    const initialResponse = await fetchWithProxy(
      `${API_CONFIG.DEEZER_API_URL}/${item.type}/${item.id}/top?limit=50`
    );

    if (initialResponse?.data) {
      initialResponse.data
        .filter((track: any) => track.preview && track.title)
        .forEach((track: any) => {
          tracksMap.set(track.id.toString(), {
            id: track.id.toString(),
            title: track.title,
            preview: track.preview,
            artist: {
              id: track.artist.id.toString(),
              name: track.artist.name
            },
            album: {
              id: track.album.id.toString(),
              title: track.album.title,
              cover: track.album.cover_medium
            },
            rank: track.rank || 0
          });
        });
    }

    // If we need more tracks and it's an artist, get tracks from related artists
    if (tracksMap.size < 20 && item.type === 'artist') {
      const relatedArtists = await fetchWithProxy(
        `${API_CONFIG.DEEZER_API_URL}/artist/${item.id}/related`
      );

      if (relatedArtists?.data) {
        const relatedArtistIds = relatedArtists.data
          .slice(0, 3)
          .map((artist: any) => artist.id);

        const relatedTracks = await batchRequests<any>(
          relatedArtistIds.map(id => 
            `${API_CONFIG.DEEZER_API_URL}/artist/${id}/top?limit=20`
          )
        );

        relatedTracks.forEach(response => {
          if (response?.data) {
            response.data
              .filter((track: any) => track.preview && track.title)
              .forEach((track: any) => {
                tracksMap.set(track.id.toString(), {
                  id: track.id.toString(),
                  title: track.title,
                  preview: track.preview,
                  artist: {
                    id: track.artist.id.toString(),
                    name: track.artist.name
                  },
                  album: {
                    id: track.album.id.toString(),
                    title: track.album.title,
                    cover: track.album.cover_medium
                  },
                  rank: track.rank || 0
                });
              });
          }
        });
      }
    }

    const allTracks = Array.from(tracksMap.values());
    
    if (allTracks.length < 20) {
      throw new Error('Not enough tracks found. Please try another selection.');
    }

    // Filter tracks based on difficulty
    const filteredTracks = filterTracksByDifficulty(allTracks, difficulty);

    if (filteredTracks.length < 20) {
      // If we don't have enough tracks after filtering, use all tracks
      console.warn('Not enough tracks for selected difficulty, using all available tracks');
      return allTracks
        .sort(() => Math.random() - 0.5)
        .slice(0, Math.min(allTracks.length, 40));
    }

    // Shuffle and return appropriate number of tracks
    return filteredTracks
      .sort(() => Math.random() - 0.5)
      .slice(0, Math.min(filteredTracks.length, 40));

  } catch (error) {
    console.error('Error fetching tracks:', error);
    throw error;
  }
};

let currentProxyIndex = 0;

const getNextProxy = () => {
  currentProxyIndex = (currentProxyIndex + 1) % CORS_PROXIES.length;
  return CORS_PROXIES[currentProxyIndex];
};

export async function searchMusic(query: string): Promise<SearchItem[]> {
  if (!query.trim()) {
    return [];
  }

  try {
    const [artistsResponse, playlistsResponse] = await Promise.allSettled([
      fetchWithRetry(`${DEEZER_API}/search/artist?q=${encodeURIComponent(query)}&limit=5`),
      fetchWithRetry(`${DEEZER_API}/search/playlist?q=${encodeURIComponent(query)}&limit=5`)
    ]);

    const artists: SearchItem[] = [];
    const playlists: SearchItem[] = [];

    if (artistsResponse.status === 'fulfilled' && artistsResponse.value.data) {
      artists.push(...artistsResponse.value.data.map((artist: any) => ({
        id: artist.id.toString(),
        name: artist.name,
        type: 'artist',
        image: artist.picture_medium || null
      })));
    }

    if (playlistsResponse.status === 'fulfilled' && playlistsResponse.value.data) {
      playlists.push(...playlistsResponse.value.data.map((playlist: any) => ({
        id: playlist.id.toString(),
        name: playlist.title,
        type: 'playlist',
        image: playlist.picture_medium || null
      })));
    }

    const results = [...artists, ...playlists];
    
    if (results.length === 0) {
      throw new Error('No results found. Try a different search term.');
    }

    return results;
  } catch (error) {
    console.error('Search error:', error);
    if (error instanceof Error && error.message === 'No results found. Try a different search term.') {
      return [];
    }
    throw new Error('Failed to search music. Please try again.');
  }
}

// Optimized getRelatedArtists with caching
export const getRelatedArtists = async (artistId: string): Promise<SearchItem[]> => {
  try {
    const response = await fetchWithProxy(`${API_CONFIG.DEEZER_API_URL}/artist/${artistId}/related`);
    if (!response.data) return [];

    return response.data
      .filter((artist: any) => artist.picture_medium)
      .map((artist: any) => ({
        id: artist.id.toString(),
        name: artist.name,
        type: 'artist',
        image: artist.picture_medium,
        fans: artist.nb_fan || 0
      }))
      .sort((a, b) => (b.fans || 0) - (a.fans || 0))
      .slice(0, 4);
  } catch (error) {
    console.error('Error fetching related artists:', error);
    throw error;
  }
};

// Preload audio
export const preloadAudio = (url: string): Promise<void> => {
  return new Promise((resolve, reject) => {
    const audio = new Audio();
    audio.preload = 'auto';
    
    audio.oncanplaythrough = () => {
      // Audio is loaded
      audio.oncanplaythrough = null; // Clean up
      resolve();
    };

    audio.onerror = () => {
      reject(new Error(`Failed to load audio: ${url}`));
    };

    audio.src = url;
    audio.load();
  });
};

// Get tracks for game with preloading
export const getTracksForGameWithPreload = async (
  item: SearchItem,
  difficulty: Difficulty
): Promise<Track[]> => {
  try {
    // First get all tracks
    const tracks = await getTracksForGame(item, difficulty);
    
    if (!tracks || tracks.length === 0) {
      throw new Error('No tracks found');
    }

    // Preload all track previews in parallel
    const preloadPromises = tracks.map(track => 
      track.preview ? preloadAudio(track.preview) : Promise.resolve()
    );

    // Wait for all tracks to be preloaded
    await Promise.all(preloadPromises);

    return tracks;
  } catch (error) {
    console.error('Error getting and preloading tracks:', error);
    throw error;
  }
};

// Search for artists
export const searchArtists = async (query: string): Promise<SearchItem[]> => {
  try {
    const response = await fetchWithRetry(`${DEEZER_API}/search/artist?q=${encodeURIComponent(query)}`);
    if (!response.data) return [];

    return response.data
      .filter((artist: any) => artist.picture_medium) // Only return artists with images
      .map((artist: any) => ({
        id: artist.id.toString(),
        name: artist.name,
        type: 'artist',
        image: artist.picture_medium
      }));
  } catch (error) {
    console.error('Error searching artists:', error);
    throw error;
  }
};

// Get artist tracks for the game
export const getArtistTracks = async (artistId: string): Promise<any[]> => {
  try {
    const response = await fetchWithRetry(`${DEEZER_API}/artist/${artistId}/top?limit=50`);
    if (!response.data) return [];

    return response.data
      .filter((track: any) => track.preview) // Only return tracks with preview URLs
      .map((track: any) => ({
        id: track.id.toString(),
        title: track.title,
        preview: track.preview,
        artist: track.artist.name,
        album: {
          title: track.album.title,
          cover: track.album.cover_medium
        }
      }));
  } catch (error) {
    console.error('Error fetching artist tracks:', error);
    throw error;
  }
};

export const searchItems = async (query: string, includePlaylist: boolean = false): Promise<SearchItem[]> => {
  try {
    const results = new Map<string, SearchItem>();
    
    // Search for artists
    const artistResponse = await fetchWithProxy(
      `${API_CONFIG.DEEZER_API_URL}/search/artist?q=${encodeURIComponent(query)}&limit=5`
    );

    if (artistResponse?.data) {
      artistResponse.data.forEach((artist: any) => {
        results.set(artist.id.toString(), {
          id: artist.id.toString(),
          name: artist.name,
          type: 'artist',
          image: artist.picture_medium,
          fans: artist.nb_fan
        });
      });
    }

    // Search for playlists if enabled
    if (includePlaylist) {
      const playlistResponse = await fetchWithProxy(
        `${API_CONFIG.DEEZER_API_URL}/search/playlist?q=${encodeURIComponent(query)}&limit=5`
      );

      if (playlistResponse?.data) {
        playlistResponse.data.forEach((playlist: any) => {
          results.set(playlist.id.toString(), {
            id: playlist.id.toString(),
            name: playlist.title,
            type: 'playlist',
            image: playlist.picture_medium,
            tracksCount: playlist.nb_tracks
          });
        });
      }
    }

    return Array.from(results.values());
  } catch (error) {
    console.error('Error searching items:', error);
    throw error;
  }
};