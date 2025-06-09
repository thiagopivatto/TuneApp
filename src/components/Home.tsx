import { useState } from 'react';
import { SearchItem, GameSettings, Difficulty, GameMode } from '../types/spotify';
import GenreSelect from './GenreSelect';
import { getTopArtistsByGenre, getArtistTracks } from '../services/music';

interface HomeProps {
  onGameStart: (item: SearchItem, settings: GameSettings, tracks: any[]) => void;
}

const Home = ({ onGameStart }: HomeProps) => {
  const [artists, setArtists] = useState<SearchItem[]>([]);
  const [selectedItem, setSelectedItem] = useState<SearchItem | null>(null);
  const [settings, setSettings] = useState<GameSettings>({
    difficulty: Difficulty.Easy,
    mode: GameMode.SinglePlayer,
    questionsCount: 10,
    timeLimit: 30000
  });

  const handleGenreSelect = async (genreId: string) => {
    try {
      const artistsList = await getTopArtistsByGenre(genreId);
      setArtists(artistsList);
    } catch (error) {
      console.error('Error loading artists:', error);
    }
  };

  const handleStartGame = async () => {
    if (selectedItem) {
      try {
        const tracks = await getArtistTracks(selectedItem.id);
        if (tracks.length < settings.questionsCount) {
          console.error('Not enough tracks available');
          return;
        }
        onGameStart(selectedItem, settings, tracks);
      } catch (error) {
        console.error('Error starting game:', error);
      }
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-purple-900 to-black text-white p-4">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-4xl font-bold text-center mb-8">TuneApp</h1>
        
        {/* Game Settings */}
        <div className="bg-purple-900 bg-opacity-30 rounded-lg p-6 mb-6">
          <h2 className="text-2xl font-semibold mb-4">Game Settings</h2>
          
          {/* Difficulty Selection */}
          <div className="mb-6">
            <h3 className="text-lg font-medium mb-3">Select Difficulty</h3>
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
                  <div className="text-sm text-gray-300">{option.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Genre Selection */}
          <div>
            <h3 className="text-lg font-medium mb-3">Select Genre</h3>
            <GenreSelect onGenreSelect={handleGenreSelect} />
          </div>

          {/* Artists Grid */}
          {artists.length > 0 && (
            <div className="mt-6">
              <h3 className="text-lg font-medium mb-4">Top Artists</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {artists.map((artist) => (
                  <button
                    key={artist.id}
                    onClick={() => setSelectedItem(artist)}
                    className={`p-3 rounded-lg text-center transition-all ${
                      selectedItem?.id === artist.id
                        ? 'bg-purple-600 bg-opacity-50 ring-2 ring-purple-500'
                        : 'bg-purple-900 bg-opacity-30 hover:bg-opacity-40'
                    }`}
                  >
                    {artist.image && (
                      <img
                        src={artist.image}
                        alt={artist.name}
                        className="w-24 h-24 mx-auto rounded-full mb-2"
                      />
                    )}
                    <div className="font-medium">{artist.name}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Start Game Button */}
          <button
            onClick={handleStartGame}
            disabled={!selectedItem}
            className={`mt-6 w-full p-4 rounded-lg text-white font-medium transition-all ${
              !selectedItem ? 'bg-gray-600 cursor-not-allowed' : 'bg-purple-600 hover:bg-purple-500'
            }`}
          >
            {selectedItem ? 'Start Game' : 'Select an Artist'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default Home; 