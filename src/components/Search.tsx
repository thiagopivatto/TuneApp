import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { SearchItem } from '../types/spotify';
import { searchArtists, searchItems } from '../services/music';
import { debounce } from 'lodash';
import LoadingSpinner from './LoadingSpinner';

interface Props {
  onSelect: (item: SearchItem) => void;
  includePlaylist?: boolean;
}

export default function Search({ onSelect, includePlaylist = false }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const searchRef = useRef<HTMLDivElement>(null);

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
    setQuery(value);
    handleSearch(value);
  };

  const handleItemSelect = (item: SearchItem) => {
    onSelect(item);
    setQuery(item.name);
    setResults([]);
  };

  return (
    <div ref={searchRef} className="relative">
      <div className="relative">
        <input
          type="text"
          value={query}
          onChange={handleInputChange}
          placeholder={`Search for ${includePlaylist ? 'artist or playlist' : 'artist'}`}
          className="w-full bg-purple-900 bg-opacity-30 rounded-lg p-3 pl-10 outline-none focus:ring-2 focus:ring-purple-500"
        />
        <div className="absolute left-3 top-1/2 -translate-y-1/2">
          <svg
            className="w-5 h-5 text-gray-400"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
        </div>
        {isLoading && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2">
            <LoadingSpinner size="small" />
          </div>
        )}
      </div>

      {results.length > 0 && (
        <div className="absolute z-10 w-full mt-2 bg-purple-900 bg-opacity-95 rounded-lg shadow-xl max-h-60 overflow-y-auto">
          {results.map((item) => (
            <button
              key={item.id}
              onClick={() => handleItemSelect(item)}
              className="w-full flex items-center space-x-3 p-3 hover:bg-purple-800 transition-colors"
            >
              {item.image && (
                <img src={item.image} alt={item.name} className="w-10 h-10 rounded object-cover" />
              )}
              <div className="flex-1 text-left">
                <div className="font-medium line-clamp-1">{item.name}</div>
                <div className="text-sm text-gray-400">
                  {item.type.charAt(0).toUpperCase() + item.type.slice(1)}
                  {item.type === 'artist' && item.fans && (
                    <span> • {formatNumber(item.fans)} fans</span>
                  )}
                  {item.type === 'playlist' && item.tracksCount && (
                    <span> • {item.tracksCount} tracks</span>
                  )}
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

function formatNumber(num: number): string {
  if (num >= 1000000) {
    return (num / 1000000).toFixed(1) + 'M';
  }
  if (num >= 1000) {
    return (num / 1000).toFixed(1) + 'K';
  }
  return num.toString();
} 