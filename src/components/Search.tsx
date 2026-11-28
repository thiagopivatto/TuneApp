import { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Source } from '../types/game';
import { searchCatalog } from '../services/music';
import { debounce } from '../utils/debounce';
import LoadingSpinner from './LoadingSpinner';
import { useLanguage } from '../context/LanguageContext';

interface Props {
  onSelect: (item: Source) => void;
  includePlaylist?: boolean;
}

const MAX_RESULTS = 6;

interface Position {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
}

/** Mistura artistas e playlists para caber em 6 resultados sem rolagem. */
function pickVisible(results: Source[]): Source[] {
  const artists = results.filter((r) => r.type === 'artist');
  const others = results.filter((r) => r.type !== 'artist');
  const artistCount = Math.min(artists.length, MAX_RESULTS - Math.min(others.length, 2));
  const otherCount = Math.min(others.length, MAX_RESULTS - artistCount);
  return [...artists.slice(0, artistCount), ...others.slice(0, otherCount)];
}

export default function Search({ onSelect, includePlaylist = true }: Props) {
  const [searchTerm, setSearchTerm] = useState('');
  const [results, setResults] = useState<Source[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [position, setPosition] = useState<Position | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const latestQueryRef = useRef('');
  const { t } = useLanguage();

  const visible = useMemo(() => pickVisible(results), [results]);
  const open = visible.length > 0;

  const closeResults = useCallback(() => {
    setResults([]);
    setHasSearched(false);
    setActiveIndex(-1);
  }, []);

  // Fecha ao clicar fora (o dropdown fica em um portal, fora do wrapper).
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (wrapperRef.current?.contains(target) || dropdownRef.current?.contains(target)) return;
      closeResults();
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [closeResults]);

  // Posiciona o dropdown (fixed) em relacao ao campo, acima ou abaixo conforme o espaco.
  const updatePosition = useCallback(() => {
    const input = wrapperRef.current;
    // Defensivo: o wrapper sempre esta montado quando o dropdown e posicionado.
    /* v8 ignore next -- @preserve */
    if (!input) return;
    const rect = input.getBoundingClientRect();
    const needed = 260;
    const spaceBelow = window.innerHeight - rect.bottom;
    const width = Math.min(Math.max(rect.width, 280), window.innerWidth - 16);
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);

    if (spaceBelow < needed && rect.top > spaceBelow) {
      setPosition({ left, width, bottom: window.innerHeight - rect.top + 6 });
    } else {
      setPosition({ left, width, top: rect.bottom + 6 });
    }
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, updatePosition]);

  const debouncedSearch = useMemo(
    () =>
      debounce(async (searchQuery: string) => {
        const trimmed = searchQuery.trim();
        // Defensivo: handleInputChange ja cancela e nao dispara a busca com texto vazio.
        /* v8 ignore start -- @preserve */
        if (!trimmed) {
          setResults([]);
          setHasSearched(false);
          setError(null);
          return;
        }
        /* v8 ignore stop -- @preserve */

        latestQueryRef.current = trimmed;
        try {
          setIsLoading(true);
          setError(null);
          const searchResults = await searchCatalog(trimmed, includePlaylist);
          if (latestQueryRef.current === trimmed) {
            setResults(searchResults);
            setActiveIndex(-1);
            setHasSearched(true);
          }
        } catch {
          if (latestQueryRef.current === trimmed) {
            setResults([]);
            setError(t('searchError'));
          }
        } finally {
          if (latestQueryRef.current === trimmed) {
            setIsLoading(false);
          }
        }
      }, 300),
    [includePlaylist, t]
  );

  useEffect(() => {
    return () => debouncedSearch.cancel();
  }, [debouncedSearch]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchTerm(value);
    if (!value.trim()) {
      debouncedSearch.cancel();
      latestQueryRef.current = '';
      setResults([]);
      setHasSearched(false);
      setError(null);
      setIsLoading(false);
      return;
    }
    debouncedSearch(value);
  };

  const handleItemSelect = (item: Source) => {
    debouncedSearch.cancel();
    onSelect(item);
    setSearchTerm(item.name);
    closeResults();
    setError(null);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open) return;
    if (event.key === 'Escape') {
      event.stopPropagation();
      closeResults();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % visible.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((index) => (index <= 0 ? visible.length - 1 : index - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      handleItemSelect(visible[activeIndex >= 0 ? activeIndex : 0]);
    }
  };

  return (
    <div ref={wrapperRef} className="relative">
      <div className="relative">
        <input
          type="text"
          value={searchTerm}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onFocus={() => open && updatePosition()}
          placeholder={t('searchPlaceholder')}
          aria-label={t('searchPlaceholder')}
          aria-expanded={open}
          aria-autocomplete="list"
          role="combobox"
          className="w-full h-12 px-4 pr-12 rounded-2xl bg-white border-[3px] border-ink text-ink font-semibold placeholder:text-ink/40
            focus:outline-none focus:ring-4 focus:ring-candy-blue/60 transition-shadow"
        />
        {isLoading && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2">
            <LoadingSpinner size="small" />
          </div>
        )}
      </div>

      {open &&
        position &&
        createPortal(
          <div
            ref={dropdownRef}
            role="listbox"
            style={{
              position: 'fixed',
              left: position.left,
              width: position.width,
              top: position.top,
              bottom: position.bottom,
              zIndex: 1000,
            }}
            className="p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 bg-white text-ink border-[3px] border-ink rounded-2xl shadow-pop"
          >
            {visible.map((item, index) => (
              <button
                key={`${item.type}-${item.id}`}
                type="button"
                role="option"
                aria-selected={index === activeIndex}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => handleItemSelect(item)}
                className={`flex items-center gap-2.5 p-2 min-h-[2.75rem] rounded-xl text-left transition-colors ${
                  index === activeIndex ? 'bg-candy-yellow' : 'hover:bg-grape-50'
                }`}
              >
                {item.image ? (
                  <img src={item.image} alt="" className="w-10 h-10 rounded-lg border-2 border-ink object-cover flex-shrink-0" />
                ) : (
                  <div className="w-10 h-10 rounded-lg border-2 border-ink bg-grape-200 flex items-center justify-center flex-shrink-0">
                    ♪
                  </div>
                )}
                <div className="min-w-0">
                  <div className="font-display font-semibold truncate text-sm">{item.name}</div>
                  <div className="text-xs font-semibold opacity-70">
                    {item.type === 'artist' ? t('selectedArtist') : t('selectedPlaylist')}
                  </div>
                </div>
              </button>
            ))}
          </div>,
          document.body
        )}

      {!isLoading && hasSearched && results.length === 0 && !error && (
        <div className="mt-2 text-sm font-semibold opacity-70">{t('noResults')}</div>
      )}

      {error && <div className="mt-2 text-candy-red font-bold text-sm">{error}</div>}
    </div>
  );
}
