import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Source } from '../../types/game';
import { searchGenreCatalog } from '../../services/genres';
import { searchArtists, searchPlaylists } from '../../services/music';
import { debounce } from '../../utils/debounce';
import { useLanguage } from '../../context/LanguageContext';
import LoadingSpinner from '../LoadingSpinner';
import { Card } from '../ui';
import SourceGrid from './SourceGrid';
import { INPUT_CLASS } from './styles';

interface Props {
  selected: Source | null;
  onSelect: (source: Source) => void;
  /** Verdadeiro enquanto há texto: a grade de categorias sai da frente. */
  onActive: (active: boolean) => void;
  /** No modo adivinhe o artista a busca não devolve artistas. */
  excludeArtists?: boolean;
}

const DEBOUNCE_MS = 350;

async function searchAll(query: string, excludeArtists: boolean): Promise<Source[]> {
  const genres = searchGenreCatalog(query).slice(0, 6);
  const [artists, playlists] = await Promise.allSettled([
    excludeArtists ? Promise.resolve([]) : searchArtists(query),
    searchPlaylists(query),
  ]);
  if (artists.status === 'rejected' && playlists.status === 'rejected' && genres.length === 0) {
    throw new Error('SEARCH_FAILED');
  }
  return [
    ...genres,
    ...(artists.status === 'fulfilled' ? artists.value.slice(0, 8) : []),
    ...(playlists.status === 'fulfilled' ? playlists.value.slice(0, 8) : []),
  ];
}

/** Busca única da tela de tipo: artista, gênero e playlist, cada um com a pill do tipo. */
export default function TypeSearch({ selected, onSelect, onActive, excludeArtists = false }: Props) {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Source[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const latest = useRef('');

  const runSearch = useMemo(
    () =>
      debounce(async (text: string) => {
        setStatus('loading');
        try {
          const found = await searchAll(text, excludeArtists);
          if (latest.current !== text) return;
          setResults(found);
          setStatus('ready');
        } catch {
          if (latest.current === text) setStatus('error');
        }
      }, DEBOUNCE_MS),
    [excludeArtists]
  );

  useEffect(() => () => runSearch.cancel(), [runSearch, excludeArtists]);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    const text = value.trim();
    setQuery(value);
    latest.current = text;
    onActive(text.length > 0);
    if (!text) {
      runSearch.cancel();
      setResults([]);
      setStatus('idle');
      return;
    }
    runSearch(text);
  };

  return (
    <div className="mb-3 flex flex-col gap-3">
      <input
        type="text"
        value={query}
        onChange={handleChange}
        placeholder={t(excludeArtists ? 'pickSearchNoArtist' : 'pickSearchAll')}
        aria-label={t(excludeArtists ? 'pickSearchNoArtist' : 'pickSearchAll')}
        autoComplete="off"
        className={INPUT_CLASS}
      />
      {status === 'loading' && (
        <div className="flex justify-center py-6" role="status">
          <LoadingSpinner size="medium" />
        </div>
      )}
      {status === 'error' && (
        <Card tone="paper" role="alert">
          <p className="text-center font-bold text-candy-red">{t('searchError')}</p>
        </Card>
      )}
      {status === 'ready' && results.length === 0 && (
        <Card tone="paper">
          <p className="text-center font-bold">{t('noResults')}</p>
        </Card>
      )}
      {status === 'ready' && results.length > 0 && (
        <SourceGrid items={results} selected={selected} onSelect={onSelect} />
      )}
    </div>
  );
}
