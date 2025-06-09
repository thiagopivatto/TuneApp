import { useState, useEffect, useRef, useCallback } from 'react';
import { SearchItem } from '../types/spotify';
import { searchItems } from '../services/music';
import { debounce } from 'lodash';
import LoadingSpinner from './LoadingSpinner';
import { useLanguage } from '../context/LanguageContext';

interface Props {
  onSelect: (item: SearchItem) => void;
  includePlaylist?: boolean;
}

export default function Search({ onSelect, includePlaylist = false }: Props) {
  const [searchTerm, setSearchTerm] = useState('');
  const [results, setResults] = useState<SearchItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const { t } = useLanguage();

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setResults([]);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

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
        console.error('Search error:', error);
        setError('Failed to search. Please try again.');
      } finally {
        setIsLoading(false);
      }
    }, 300),
    [includePlaylist]
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchTerm(value);
    handleSearch(value);
  };

  const handleItemSelect = (item: SearchItem) => {
    onSelect(item);
    setSearchTerm(item.name);
    setResults([]);
  };

  return (
    <div ref={searchRef} className="relative">
      <div className="relative">
        <input
          type="text"
          value={searchTerm}
          onChange={handleInputChange}
          placeholder={t('searchPlaceholder')}
          className="w-full py-3 px-4 rounded-xl bg-[#ffffff08] border border-[#ffffff20] text-white placeholder-[#ffffff40]
            focus:outline-none focus:border-[#4ff4f940] focus:ring-2 focus:ring-[#4ff4f940] transition-all duration-300"
        />
        {isLoading && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2">
            <LoadingSpinner size="small" />
          </div>
        )}
      </div>

      {results.length > 0 && (
        <div className="absolute left-0 right-0 mt-2 py-2 bg-[#1a1f2e] border border-[#ffffff20] rounded-xl shadow-lg z-30
          max-h-[300px] overflow-y-auto custom-scrollbar">
          {results.map((item) => (
            <button
              key={item.id}
              onClick={() => handleItemSelect(item)}
              className="w-full px-4 py-3 flex items-center gap-3 hover:bg-[#ffffff08] transition-colors duration-300"
            >
              {item.image && (
                <img
                  src={item.image}
                  alt={item.name}
                  className="w-12 h-12 rounded-lg object-cover flex-shrink-0"
                />
              )}
              <div className="text-left overflow-hidden">
                <div className="font-medium text-white truncate">{item.name}</div>
                <div className="text-sm text-[#ffffff60]">
                  {item.type === 'artist' ? t('selectedArtist') : t('selectedPlaylist')}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {error && <div className="mt-2 text-red-400 text-sm">{error}</div>}
    </div>
  );
} 