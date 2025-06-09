import { useState } from 'react';
import { SearchItem, GameSettings, Difficulty, Genre } from '../types/spotify';
import Search from './Search';
import { getTopArtistsByGenre, getArtistTracks, GENRES } from '../services/music';
import LoadingSpinner from './LoadingSpinner';
import RulesModal from './RulesModal';
import VolumeModal from './VolumeModal';

interface Props {
  onGameStart: (item: SearchItem, settings: GameSettings, tracks: any[]) => void;
}

export default function Home({ onGameStart }: Props) {
  const [genres] = useState<Genre[]>(Object.values(GENRES));
  const [selectedGenre, setSelectedGenre] = useState<Genre | null>(null);
  const [artists, setArtists] = useState<SearchItem[]>([]);
  const [selectedItem, setSelectedItem] = useState<SearchItem | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingArtists, setIsLoadingArtists] = useState(false);
  const [settings, setSettings] = useState<GameSettings>({
    difficulty: Difficulty.Medium,
    questionsCount: 10,
    timeLimit: 5000
  });
  const [showRules, setShowRules] = useState(false);
  const [showVolume, setShowVolume] = useState(false);

  const handleGenreSelect = async (genre: Genre) => {
    try {
      setIsLoadingArtists(true);
      setSelectedGenre(genre);
      const artists = await getTopArtistsByGenre(genre.id);
      setArtists(artists);
    } catch (error) {
      console.error('Error loading artists:', error);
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
        const tracks = await getArtistTracks(selectedItem.id);
        if (tracks.length < settings.questionsCount) {
          console.error(`Not enough tracks available for ${selectedItem.name}`);
          return;
        }
        onGameStart(selectedItem, settings, tracks);
      } catch (error) {
        console.error('Error starting game:', error);
      } finally {
        setIsLoading(false);
      }
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0f1729] via-[#0a0f1d] to-[#1a0f2e] px-4 py-8 font-['Outfit']">
      <div className="max-w-7xl mx-auto">
        {/* Header Section with Title and Buttons */}
        <div className="flex flex-col items-center mb-12">
          <h1 className="text-5xl md:text-6xl font-black text-center mb-8 bg-gradient-to-r from-[#4ff4f9] via-[#4facff] to-[#9c6fff] text-transparent bg-clip-text drop-shadow-[0_0_10px_rgba(79,244,249,0.3)]">
            Guess That Tune
          </h1>
          
          <div className="flex gap-4">
            <button
              onClick={() => setShowRules(true)}
              className="py-3 px-6 rounded-xl font-medium transition-all duration-300
                bg-[#ffffff08] border border-[#ffffff20] text-[#4ff4f9]
                hover:bg-[#ffffff10] hover:border-[#4ff4f940] hover:scale-[1.02]
                flex items-center gap-2"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Rules
            </button>
            
            <button
              onClick={() => setShowVolume(true)}
              className="py-3 px-6 rounded-xl font-medium transition-all duration-300
                bg-[#ffffff08] border border-[#ffffff20] text-[#4ff4f9]
                hover:bg-[#ffffff10] hover:border-[#4ff4f940] hover:scale-[1.02]
                flex items-center gap-2"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072M18.364 5.636a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
              </svg>
              Volume
            </button>
          </div>
        </div>

        {/* Search and Genre Selection Section */}
        <div className="glass-card p-6 rounded-2xl mb-8 bg-[#ffffff05] backdrop-blur-xl border border-[#ffffff10] shadow-[0_0_15px_rgba(79,244,249,0.1)]">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Search Section */}
            <div>
              <h2 className="text-2xl font-bold mb-4 text-white">Search Artist or Playlist</h2>
              <Search onSelect={handleItemSelect} includePlaylist={true} />
              
              {/* Selected Item Display */}
              {selectedItem && (
                <div className="mt-4 p-4 rounded-xl bg-[#ffffff08] border border-[#ffffff10]">
                  <div className="flex items-center space-x-4">
                    {selectedItem.image && (
                      <img
                        src={selectedItem.image}
                        alt={selectedItem.name}
                        className="w-16 h-16 rounded-lg object-cover"
                      />
                    )}
                    <div>
                      <div className="font-semibold text-white">{selectedItem.name}</div>
                      <div className="text-sm text-[#4ff4f980]">
                        {selectedItem.type.charAt(0).toUpperCase() + selectedItem.type.slice(1)}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Genres Section */}
            <div>
              <h2 className="text-2xl font-bold mb-4 text-white">Select Genre</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {genres.map((genre) => (
                  <button
                    key={genre.id}
                    onClick={() => handleGenreSelect(genre)}
                    className={`p-4 rounded-xl text-center transition-all duration-300 ${
                      selectedGenre?.id === genre.id
                        ? 'bg-[#4ff4f920] border-2 border-[#4ff4f940] shadow-[0_0_10px_rgba(79,244,249,0.2)]'
                        : 'bg-[#ffffff08] border border-[#ffffff10] hover:bg-[#ffffff10]'
                    }`}
                  >
                    <div className="text-2xl mb-2">{genre.picture}</div>
                    <div className="font-medium text-white">{genre.name}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Artists Grid Section */}
        {isLoadingArtists ? (
          <div className="glass-card p-8 rounded-2xl bg-[#ffffff05] backdrop-blur-xl border border-[#ffffff10] flex items-center justify-center">
            <LoadingSpinner />
          </div>
        ) : artists.length > 0 ? (
          <div className="glass-card p-6 rounded-2xl bg-[#ffffff05] backdrop-blur-xl border border-[#ffffff10]">
            <h3 className="text-2xl font-bold mb-6 text-white">Top Artists in {selectedGenre?.name}</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {artists.map((artist) => (
                <button
                  key={artist.id}
                  onClick={() => handleItemSelect(artist)}
                  className={`relative aspect-square rounded-xl overflow-hidden group transition-all duration-300 ${
                    selectedItem?.id === artist.id 
                      ? 'ring-2 ring-[#4ff4f9] shadow-[0_0_15px_rgba(79,244,249,0.3)]' 
                      : 'hover:shadow-[0_0_15px_rgba(79,244,249,0.2)]'
                  }`}
                >
                  {artist.image && (
                    <img
                      src={artist.image}
                      alt={artist.name}
                      className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 to-transparent flex items-end p-4">
                    <span className="font-medium text-white line-clamp-2 text-sm sm:text-base">{artist.name}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {/* Game Settings */}
        {selectedItem && (
          <div className="glass-card p-6 rounded-2xl mt-8 bg-[#ffffff05] backdrop-blur-xl border border-[#ffffff10]">
            <h2 className="text-2xl font-bold mb-6 text-white">Game Settings</h2>
            <div className="space-y-8 mb-8">
              {/* Difficulty Buttons */}
              <div>
                <label className="block text-lg font-medium mb-4 text-[#4ff4f9]">Difficulty</label>
                <div className="grid grid-cols-3 gap-4">
                  {Object.values(Difficulty).map((diff) => (
                    <button
                      key={diff}
                      onClick={() => setSettings({ ...settings, difficulty: diff })}
                      className={`p-4 rounded-xl text-center transition-all duration-300 ${
                        settings.difficulty === diff
                          ? 'bg-[#4ff4f920] border-2 border-[#4ff4f940] shadow-[0_0_10px_rgba(79,244,249,0.2)]'
                          : 'bg-[#ffffff08] border border-[#ffffff10] hover:bg-[#ffffff10]'
                      }`}
                    >
                      {diff.charAt(0).toUpperCase() + diff.slice(1).toLowerCase()}
                    </button>
                  ))}
                </div>
              </div>

              {/* Questions Count Buttons */}
              <div>
                <label className="block text-lg font-medium mb-4 text-[#4ff4f9]">Number of Questions</label>
                <div className="grid grid-cols-4 gap-4">
                  {[5, 10, 15, 20].map((count) => (
                    <button
                      key={count}
                      onClick={() => setSettings({ ...settings, questionsCount: count })}
                      className={`p-4 rounded-xl text-center transition-all duration-300 ${
                        settings.questionsCount === count
                          ? 'bg-[#4ff4f920] border-2 border-[#4ff4f940] shadow-[0_0_10px_rgba(79,244,249,0.2)]'
                          : 'bg-[#ffffff08] border border-[#ffffff10] hover:bg-[#ffffff10]'
                      }`}
                    >
                      {count}
                    </button>
                  ))}
                </div>
              </div>

              {/* Time Limit Buttons */}
              <div>
                <label className="block text-lg font-medium mb-4 text-[#4ff4f9]">Time Limit (seconds)</label>
                <div className="grid grid-cols-4 gap-4">
                  {[3, 5, 10, 15].map((seconds) => (
                    <button
                      key={seconds}
                      onClick={() => setSettings({ ...settings, timeLimit: seconds * 1000 })}
                      className={`p-4 rounded-xl text-center transition-all duration-300 ${
                        settings.timeLimit === seconds * 1000
                          ? 'bg-[#4ff4f920] border-2 border-[#4ff4f940] shadow-[0_0_10px_rgba(79,244,249,0.2)]'
                          : 'bg-[#ffffff08] border border-[#ffffff10] hover:bg-[#ffffff10]'
                      }`}
                    >
                      {seconds}s
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              onClick={handleStartGame}
              disabled={isLoading}
              className="w-full py-4 px-8 rounded-xl font-bold text-lg transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed
                bg-gradient-to-r from-[#4ff4f9] to-[#9c6fff] hover:shadow-[0_0_20px_rgba(79,244,249,0.4)]
                text-black hover:scale-[1.02]"
            >
              {isLoading ? <LoadingSpinner size="small" /> : 'Start Game'}
            </button>
          </div>
        )}
      </div>

      {/* Modals */}
      <RulesModal isOpen={showRules} onClose={() => setShowRules(false)} />
      <VolumeModal isOpen={showVolume} onClose={() => setShowVolume(false)} />
    </div>
  );
} 