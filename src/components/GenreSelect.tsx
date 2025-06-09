import { Genre } from '../types/spotify';
import { getTopGenres } from '../services/music';
import { useState, useEffect } from 'react';

interface Props {
  onSelectGenre: (genre: Genre) => void;
  onSelectMode: (mode: 'track' | 'artist') => void;
}

export default function GenreSelect({ onSelectGenre, onSelectMode }: Props) {
  const [genres, setGenres] = useState<Genre[]>([]);

  useEffect(() => {
    const fetchGenres = async () => {
      const fetchedGenres = await getTopGenres();
      setGenres(fetchedGenres);
    };
    fetchGenres();
  }, []);

  return (
    <div className="min-h-screen bg-spotify-black text-spotify-white p-4">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-4xl font-bold text-center mb-8">Guess That Tune</h1>
        
        <div className="mb-12">
          <h2 className="text-2xl font-semibold mb-4 text-center">Choose Your Game Mode</h2>
          <div className="flex justify-center gap-4">
            <button
              onClick={() => onSelectMode('track')}
              className="bg-spotify-green text-spotify-white font-bold py-4 px-8 rounded-full hover:scale-105 transition-transform duration-200"
            >
              Guess the Song
            </button>
            <button
              onClick={() => onSelectMode('artist')}
              className="bg-spotify-green text-spotify-white font-bold py-4 px-8 rounded-full hover:scale-105 transition-transform duration-200"
            >
              Guess the Artist
            </button>
          </div>
        </div>

        <h2 className="text-2xl font-semibold mb-6 text-center">Select Your Genre</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {genres.map((genre: Genre) => (
            <button
              key={genre.id}
              onClick={() => onSelectGenre(genre)}
              className="bg-spotify-gray p-6 rounded-lg hover:bg-opacity-80 transition-all duration-200 flex flex-col items-center gap-2 hover:scale-105"
            >
              <span className="text-4xl">{genre.picture}</span>
              <span className="text-xl font-semibold">{genre.name}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
} 