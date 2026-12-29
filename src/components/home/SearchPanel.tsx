import { ChangeEvent, useRef, useState } from 'react';
import { Source } from '../../types/game';
import { useLanguage } from '../../context/LanguageContext';
import LoadingSpinner from '../LoadingSpinner';
import { Card, EmptyState } from '../ui';
import SourceGrid from './SourceGrid';
import { INPUT_CLASS, SEARCH_ICON_CLASS, SEARCH_WRAP_CLASS } from './styles';

type Status = 'idle' | 'loading' | 'ready' | 'error';

interface Props {
  /** Funcao de busca estavel (ex.: searchArtists). */
  search: (query: string) => Promise<Source[]>;
  placeholder: string;
  selected: Source | null;
  onSelect: (source: Source) => void;
}

/** Campo de busca imediata + grade de resultados (so um tipo de fonte, definido por `search`). */
export default function SearchPanel({ search, placeholder, selected, onSelect }: Props) {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Source[]>([]);
  const [status, setStatus] = useState<Status>('idle');
  const request = useRef(0);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    const text = value.trim();
    setQuery(value);
    const id = ++request.current;
    if (!text) {
      setResults([]);
      setStatus('idle');
      return;
    }
    setStatus((current) => (current === 'ready' ? 'ready' : 'loading'));
    void search(text)
      .then((found) => {
        if (request.current !== id) return;
        setResults(found);
        setStatus('ready');
      })
      .catch(() => {
        if (request.current === id) setStatus('error');
      });
  };

  return (
    <div className="h-full min-h-0 flex flex-col gap-3">
      <div className={SEARCH_WRAP_CLASS}>
        <span aria-hidden="true" className={SEARCH_ICON_CLASS}>⌕</span>
        <input
          type="text"
        value={query}
        onChange={handleChange}
        placeholder={placeholder}
        aria-label={placeholder}
        autoComplete="off"
          className={`${INPUT_CLASS} !pl-11`}
        />
      </div>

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
