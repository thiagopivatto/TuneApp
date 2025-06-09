import { useState, useCallback } from 'react';
import { searchItems } from '../services/music';
import { SearchItem } from '../types/spotify';
import { debounce } from 'lodash';
import LoadingSpinner from './LoadingSpinner';

interface Props {
  onSelect: (item: SearchItem) => void;
  includePlaylist?: boolean;
}

const Search = ({ onSelect, includePlaylist = false }: Props) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = useCallback(
    debounce(async (searchQuery: string) => {
      if (!searchQuery.trim()) {
        setResults([]);
        return;
      }

      try {
        setIsLoading(true);
        setError(null);
        const searchResults = await searchItems(searchQuery, includePlaylist);
        setResults(searchResults);
      } catch (error) {
        console.error('Error searching:', error);
        setError('Failed to search. Please try again.');
      } finally {
        setIsLoading(false);
      }
    }, 300),
    [includePlaylist]
  );

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    setQuery(value);
    handleSearch(value);
  };

  return (
    <div className="relative">
      <div className="relative">
        <input
          type="text"
          value={query}
          onChange={handleInputChange}
          placeholder="Search for artists or playlists..."
          className="w-full p-3 rounded-lg bg-purple-900 bg-opacity-30 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
        />
        {isLoading && (
          <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
            <LoadingSpinner size="small" />
          </div>
        )}
      </div>

      {error && (
        <div className="mt-2 text-red-400 text-sm">{error}</div>
      )}

      {results.length > 0 && (
        <div className="absolute w-full mt-2 bg-purple-900 bg-opacity-95 rounded-lg shadow-xl max-h-60 overflow-y-auto">
          {results.map((item) => (
            <button
              key={item.id}
              onClick={() => onSelect(item)}
              className="w-full p-3 flex items-center gap-3 hover:bg-purple-800 transition-colors"
            >
              {item.image && (
                <img
                  src={item.image}
                  alt={item.name}
                  className="w-10 h-10 rounded object-cover"
                />
              )}
              <div className="text-left">
                <div className="font-medium">{item.name}</div>
                <div className="text-sm text-gray-400">
                  {item.type === 'artist' ? 'Artist' : 'Playlist'}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default Search; 