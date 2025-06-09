import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { SearchItem, GameSettings, Difficulty, GameMode } from '../types/spotify';
import Search from './Search';
import { getTopArtistsByGenre, getArtistTracks, GENRES } from '../services/music';
import LoadingSpinner from './LoadingSpinner';

interface Props {
  onGameStart: (item: SearchItem, settings: GameSettings, tracks: any[]) => void;
}

interface Genre {
  id: string;
  name: string;
  picture: string;
}

export default function Home({ onGameStart }: Props) {
  const [genres] = useState<Genre[]>(Object.values(GENRES));
  const [selectedGenre, setSelectedGenre] = useState<Genre | null>(null);
  const [artists, setArtists] = useState<SearchItem[]>([]);
  const [selectedItem, setSelectedItem] = useState<SearchItem | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingArtists, setIsLoadingArtists] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<GameSettings>({
    difficulty: Difficulty.Medium,
    mode: GameMode.SinglePlayer,
    questionsCount: 10,
    timeLimit: 5000
  });

  const handleGenreSelect = async (genre: Genre) => {
    try {
      setIsLoadingArtists(true);
      setError(null);
      setSelectedGenre(genre);
      const artists = await getTopArtistsByGenre(genre.id);
      setArtists(artists);
    } catch (error) {
      console.error('Error loading artists:', error);
      setError('Failed to load artists. Please try again.');
    } finally {
      setIsLoadingArtists(false);
    }
  };

  const handleItemSelect = (item: SearchItem) => {
    setSelectedItem(item);
  };

  const handleStartGame = async () => {
    if (selectedItem) {
      try {
        setIsLoading(true);
        setError(null);
        const tracks = await getArtistTracks(selectedItem.id);
        if (tracks.length < settings.questionsCount) {
          setError(`Not enough tracks available for ${selectedItem.name}. Please choose another artist.`);
          return;
        }
        onGameStart(selectedItem, settings, tracks);
      } catch (error) {
        console.error('Error starting game:', error);
        setError('Failed to start game. Please try again.');
      } finally {
        setIsLoading(false);
      }
    }
  };

  const handleBackToGenres = () => {
    setSelectedGenre(null);
    setArtists([]);
    setSelectedItem(null);
  };

  const capitalizeFirstLetter = (str: string) => {
    return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
  };

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-7xl mx-auto">
        {/* Left Side - Genres */}
        <div className="min-h-[500px] h-full">
          <div className="glass-card p-6 rounded-xl h-full">
            <h2 className="text-2xl font-bold text-white mb-6">Select Genre</h2>
            
            {/* Genres Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {genres.map((genre) => (
                <button
                  key={genre.id}
                  onClick={() => handleGenreSelect(genre)}
                  className={`p-3 rounded-lg text-center transition-all ${
                    selectedGenre?.id === genre.id
                      ? 'bg-purple-600 bg-opacity-50 ring-2 ring-purple-500'
                      : 'bg-purple-900 bg-opacity-30 hover:bg-opacity-40'
                  }`}
                >
                  <div className="text-2xl mb-1">{genre.picture}</div>
                  <div className="font-medium">{genre.name}</div>
                </button>
              ))}
            </div>

            {/* Artists Grid */}
            {isLoadingArtists ? (
              <div className="flex items-center justify-center py-12">
                <LoadingSpinner />
              </div>
            ) : artists.length > 0 ? (
              <div className="mt-6">
                <h3 className="text-lg font-medium mb-4">Top Artists in {selectedGenre?.name}</h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 overflow-y-auto max-h-[300px] pr-2">
                  {artists.map((artist) => (
                    <button
                      key={artist.id}
                      onClick={() => handleItemSelect(artist)}
                      className={`relative aspect-square rounded-lg overflow-hidden group ${
                        selectedItem?.id === artist.id ? 'ring-2 ring-purple-500' : ''
                      }`}
                    >
                      {artist.image && (
                        <img
                          src={artist.image}
                          alt={artist.name}
                          className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-110"
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent flex items-end p-3">
                        <span className="font-bold line-clamp-2">{artist.name}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {/* Right Side - Game Settings */}
        <div className="min-h-[500px] h-full">
          <div className="glass-card p-6 rounded-xl h-full flex flex-col">
            <h2 className="text-2xl font-bold text-white mb-6">Game Settings</h2>
            
            <div className="space-y-6 flex-1">
              {/* Search Section */}
              <div>
                <label className="block text-sm font-medium mb-2">Search by Artist or Playlist</label>
                <Search onSelect={handleItemSelect} includePlaylist={true} />
              </div>

              {/* Selected Item Display */}
              {selectedItem && (
                <div className="p-4 rounded-lg bg-purple-900 bg-opacity-30">
                  <div className="flex items-center space-x-3">
                    {selectedItem.image && (
                      <img
                        src={selectedItem.image}
                        alt={selectedItem.name}
                        className="w-12 h-12 rounded-lg object-cover"
                      />
                    )}
                    <div>
                      <div className="font-medium">{selectedItem.name}</div>
                      <div className="text-sm text-gray-400">
                        {selectedItem.type.charAt(0).toUpperCase() + selectedItem.type.slice(1)}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium mb-2">Difficulty</label>
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { value: Difficulty.Easy, label: 'Easy', desc: 'Popular Songs' },
                    { value: Difficulty.Medium, label: 'Normal', desc: 'All Songs' },
                    { value: Difficulty.Hard, label: 'Hard', desc: 'Rare Songs' }
                  ].map((option) => (
                    <button
                      key={option.value}
                      onClick={() => setSettings({ ...settings, difficulty: option.value })}
                      className={`p-3 rounded-lg text-center transition-all ${
                        settings.difficulty === option.value
                          ? 'bg-purple-600 bg-opacity-50 ring-2 ring-purple-500'
                          : 'bg-purple-900 bg-opacity-30 hover:bg-opacity-40'
                      }`}
                    >
                      <div className="font-medium">{option.label}</div>
                      <div className="text-xs text-gray-300 mt-1">{option.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">Questions</label>
                <div className="grid grid-cols-3 gap-3">
                  {[5, 10, 20].map((count) => (
                    <button
                      key={count}
                      onClick={() => setSettings({ ...settings, questionsCount: count })}
                      className={`p-3 rounded-lg text-center transition-all ${
                        settings.questionsCount === count
                          ? 'bg-purple-600 bg-opacity-50 ring-2 ring-purple-500'
                          : 'bg-purple-900 bg-opacity-30 hover:bg-opacity-40'
                      }`}
                    >
                      <div className="font-medium">{count}</div>
                      <div className="text-xs text-gray-300 mt-1">Songs</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">Time Limit</label>
                <div className="grid grid-cols-3 gap-3">
                  {[3, 5, 10].map((seconds) => (
                    <button
                      key={seconds}
                      onClick={() => setSettings({ ...settings, timeLimit: seconds * 1000 })}
                      className={`p-3 rounded-lg text-center transition-all ${
                        settings.timeLimit === seconds * 1000
                          ? 'bg-purple-600 bg-opacity-50 ring-2 ring-purple-500'
                          : 'bg-purple-900 bg-opacity-30 hover:bg-opacity-40'
                      }`}
                    >
                      <div className="font-medium">{seconds}s</div>
                      <div className="text-xs text-gray-300 mt-1">Per Question</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              onClick={handleStartGame}
              disabled={!selectedItem || isLoading}
              className={`mt-6 w-full p-4 rounded-lg text-white font-medium transition-all transform hover:scale-105 ${
                !selectedItem || isLoading
                  ? 'bg-gray-600 cursor-not-allowed'
                  : 'bg-purple-600 hover:bg-purple-500'
              }`}
            >
              {isLoading ? 'Loading...' : 'Start Game'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
} 