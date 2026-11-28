import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Source } from '../../types/game';
import { debounce } from '../../utils/debounce';
import { useLanguage } from '../../context/LanguageContext';
import LoadingSpinner from '../LoadingSpinner';
import { Card, EmptyState } from '../ui';
import SourceGrid from './SourceGrid';
import { INPUT_CLASS } from './styles';

type Status = 'idle' | 'loading' | 'ready' | 'error';

interface Props {
  /** Funcao de busca estavel (ex.: searchArtists). */
  search: (query: string) => Promise<Source[]>;
  placeholder: string;
  selected: Source | null;
  onSelect: (source: Source) => void;
}

const DEBOUNCE_MS = 350;

/** Campo de busca com debounce + grade de resultados (so um tipo de fonte, definido por `search`). */
export default function SearchPanel({ search, placeholder, selected, onSelect }: Props) {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Source[]>([]);
  const [status, setStatus] = useState<Status>('idle');
  // Consulta mais recente: descarta respostas de buscas antigas que chegam atrasadas.
  const latest = useRef('');

  const runSearch = useMemo(
    () =>
      debounce(async (text: string) => {
        setStatus('loading');
        try {
          const found = await search(text);
          if (latest.current !== text) return;
          setResults(found);
          setStatus('ready');
        } catch {
          if (latest.current === text) setStatus('error');
        }
      }, DEBOUNCE_MS),
    [search]
  );

  useEffect(() => () => runSearch.cancel(), [runSearch]);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    const text = value.trim();
    setQuery(value);
    latest.current = text;
    if (!text) {
      runSearch.cancel();
      setResults([]);
      setStatus('idle');
      return;
    }
    runSearch(text);
  };

  return (
    <div className="h-full min-h-0 flex flex-col gap-3">
      <input
        type="text"
        value={query}
        onChange={handleChange}
        placeholder={placeholder}
        aria-label={placeholder}
        autoComplete="off"
        className={`shrink-0 ${INPUT_CLASS}`}
      />

      <div className="flex-1 min-h-0 scroll-y pb-2">
        {status === 'loading' && (
          <div className="flex justify-center py-8" role="status">
            <LoadingSpinner size="medium" />
          </div>
        )}
        {status === 'error' && (
          <Card tone="paper" role="alert">
            <p className="text-center font-bold text-candy-red">{t('searchError')}</p>
          </Card>
        )}
        {status === 'idle' && (
          <Card tone="paper">
            <EmptyState icon="🔎" title={t('pickSearchIdle')} />
          </Card>
        )}
        {status === 'ready' &&
          (results.length === 0 ? (
            <Card tone="paper">
              <EmptyState icon="🤷" title={t('noResults')} />
            </Card>
          ) : (
            <SourceGrid items={results} selected={selected} onSelect={onSelect} />
          ))}
      </div>
    </div>
  );
}
