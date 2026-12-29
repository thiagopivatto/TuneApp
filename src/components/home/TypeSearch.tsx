import { ChangeEvent, useEffect, useRef, useState } from 'react';
import { Source } from '../../types/game';
import { searchGenreCatalog } from '../../services/genres';
import { searchArtists, searchPlaylists } from '../../services/music';
import { useLanguage } from '../../context/LanguageContext';
import LoadingSpinner from '../LoadingSpinner';
import { Card } from '../ui';
import SourceGrid from './SourceGrid';
import { INPUT_CLASS, SEARCH_ICON_CLASS, SEARCH_WRAP_CLASS } from './styles';

interface Props {
  selected: Source | null;
  onSelect: (source: Source) => void;
  /** Verdadeiro enquanto há texto: a grade de categorias sai da frente. */
  onActive: (active: boolean) => void;
  /** No modo adivinhe o artista a busca não devolve artistas. */
  excludeArtists?: boolean;
  /** Sobe quando uma fonte é escolhida, para limpar o campo. */
  resetToken?: number;
  /** Campo grande, para os layouts onde a busca é a estrela da tela. */
  large?: boolean;
}

/** Busca única da tela de tipo: gêneros na hora e artistas/playlists assim que a rede responde. */
export default function TypeSearch({
  selected,
  onSelect,
  onActive,
  excludeArtists = false,
  resetToken = 0,
  large = false,
}: Props) {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Source[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const request = useRef(0);

  useEffect(() => {
    setQuery('');
    setResults([]);
    setStatus('idle');
    request.current += 1;
    onActive(false);
    // Limpa só quando a escolha muda o token.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetToken]);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    const text = value.trim();
    setQuery(value);
    const id = ++request.current;
    onActive(text.length > 0);
    if (!text) {
      setResults([]);
      setStatus('idle');
      return;
    }

    const genres = searchGenreCatalog(text).slice(0, 6);
    let artists: Source[] = [];
    let playlists: Source[] = [];
    let pending = (excludeArtists ? 0 : 1) + 1;
    let failed = 0;
    const publish = () => {
      if (request.current !== id) return;
      const next = [...genres, ...artists, ...playlists];
      setResults(next);
      if (pending > 0) {
        setStatus(next.length > 0 ? 'ready' : 'loading');
        return;
      }
      const networkCalls = excludeArtists ? 1 : 2;
      setStatus(failed === networkCalls && genres.length === 0 ? 'error' : 'ready');
    };
    publish();

    if (!excludeArtists) {
      void searchArtists(text)
        .then((found) => {
          artists = found.slice(0, 8);
        })
        .catch(() => {
          failed += 1;
        })
        .finally(() => {
          pending -= 1;
          publish();
        });
    }
    void searchPlaylists(text)
      .then((found) => {
        playlists = found.slice(0, 8);
      })
      .catch(() => {
        failed += 1;
      })
      .finally(() => {
        pending -= 1;
        publish();
      });
  };

  return (
    <div className="mb-3 flex flex-col gap-3">
      <div className={SEARCH_WRAP_CLASS}>
        <span aria-hidden="true" className={SEARCH_ICON_CLASS}>⌕</span>
        <input
        type="text"
        value={query}
        onChange={handleChange}
        placeholder={t(excludeArtists ? 'pickSearchNoArtist' : 'pickSearchAll')}
        aria-label={t(excludeArtists ? 'pickSearchNoArtist' : 'pickSearchAll')}
        autoComplete="off"
          className={large ? `${INPUT_CLASS} !pl-11 !min-h-[3.5rem] !text-lg` : INPUT_CLASS}
        />
      </div>
      {status === 'loading' && results.length === 0 && (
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
      {results.length > 0 && status !== 'error' && (
        <SourceGrid items={results} selected={selected} onSelect={onSelect} />
      )}
    </div>
  );
}
