import { motion } from 'framer-motion';
import { useState, useEffect } from 'react';
import { Genre } from '../types/spotify';
import { getTopGenres } from '../services/music';

interface Props {
  onGenreSelect: (genre: string) => void;
}

const GenreSelect: React.FC<Props> = ({ onGenreSelect }) => {
  const [genres, setGenres] = useState<Genre[]>([]);

  useEffect(() => {
    const fetchGenres = async () => {
      try {
        const genreList = await getTopGenres();
        setGenres(genreList);
      } catch (error) {
        console.error('Error fetching genres:', error);
      }
    };
    fetchGenres();
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="flex flex-col items-center justify-center min-h-screen bg-gradient-to-b from-purple-900 to-black text-white p-4"
    >
      <h2 className="text-3xl font-bold mb-8">Choose a Genre</h2>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 max-w-2xl w-full">
        {genres.map((genre: Genre) => (
          <motion.button
            key={genre.id}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="bg-purple-700 hover:bg-purple-600 text-white font-bold py-4 px-6 rounded-lg shadow-lg transition-colors duration-200"
            onClick={() => onGenreSelect(genre.id)}
          >
            {genre.name}
          </motion.button>
        ))}
      </div>
    </motion.div>
  );
};

export default GenreSelect; 