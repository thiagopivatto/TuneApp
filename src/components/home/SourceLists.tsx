import { ReactNode, useEffect, useMemo, useState } from 'react';
import { Source } from '../../types/game';
import type { MusicTaste } from '../../types/online';
import { GENRE_FAMILIES, QUICK_PICKS, genreSource, searchGenreCatalog } from '../../services/genres';
import { getTrendingArtists, getTrendingPlaylists } from '../../services/music';
import { getRecents } from '../../storage/progress';
import { useLanguage } from '../../context/LanguageContext';
import LoadingSpinner from '../LoadingSpinner';
import { Button, Card, EmptyState } from '../ui';
import SourceGrid from './SourceGrid';
import { INPUT_CLASS } from './styles';

interface ListProps {
  selected: Source | null;
  onSelect: (source: Source) => void;
}

type LoadState<T> = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: T };

/** Carrega dados assincronos uma vez (descarta o resultado se o painel for fechado antes). */
function useLoad<T>(load: () => Promise<T>): LoadState<T> {
  const [state, setState] = useState<LoadState<T>>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    load()
      .then((data) => {
        if (!cancelled) setState({ status: 'ready', data });
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, [load]);

  return state;
}

function Message({ children }: { children: ReactNode }) {
  return <Card tone="paper">{children}</Card>;
}

/** Cabecalho/estados de carregamento e erro compartilhados pelos paineis que buscam na rede. */
function Loading<T>({ state, children }: { state: LoadState<T>; children: (data: T) => ReactNode }) {
  const { t } = useLanguage();
  if (state.status === 'loading') {
    return (
      <div className="flex justify-center py-8" role="status">
        <LoadingSpinner size="medium" />
      </div>
    );
  }
  if (state.status === 'error') {
    return (
      <Card tone="paper" role="alert">
        <p className="text-center font-bold text-candy-red">{t('searchError')}</p>
      </Card>
    );
  }
  return <>{children(state.data)}</>;
}

/* ------------------------------- Generos --------------------------------- */

export function GenresPanel({ selected, onSelect }: ListProps) {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const [familyId, setFamilyId] = useState<string | null>(null);
  const family = GENRE_FAMILIES.find((item) => item.id === familyId) ?? null;
  const matches = query.trim() ? searchGenreCatalog(query) : null;

  return (
    <div className="flex flex-col gap-3">
      <input
        type="text"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t('pickSearchGenre')}
        aria-label={t('pickSearchGenre')}
        autoComplete="off"
        className={INPUT_CLASS}
      />
      {matches ? (
        matches.length > 0 ? (
          <SourceGrid items={matches} selected={selected} onSelect={onSelect} />
        ) : (
          <Message>
            <p className="text-center font-bold">{t('noResults')}</p>
          </Message>
        )
      ) : family ? (
        <div className="flex flex-col gap-3">
          <Button variant="light" size="sm" className="self-start" onClick={() => setFamilyId(null)}>
            {t('back')}
          </Button>
          <SourceGrid items={family.subs.map(genreSource)} selected={selected} onSelect={onSelect} />
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {GENRE_FAMILIES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFamilyId(item.id)}
              className="min-h-[5.5rem] p-3 flex flex-col items-center justify-center gap-1 rounded-3xl border-[3px] border-ink bg-white text-ink shadow-pop-sm font-display text-lg font-bold transition-all active:translate-y-[3px] active:shadow-none"
            >
              <span aria-hidden="true" className="text-3xl leading-none">
                {item.emoji}
              </span>
              {item.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------ Sugestoes -------------------------------- */

export function SuggestionsPanel({ selected, onSelect, excludeArtists = false }: ListProps & { excludeArtists?: boolean }) {
  const recents = useMemo(
    () => getRecents().filter((source) => source.type !== 'decade' && !(excludeArtists && source.type === 'artist')),
    [excludeArtists]
  );
  const quickIds = new Set(QUICK_PICKS.map((source) => `${source.type}:${source.id}`));
  const items = [...QUICK_PICKS, ...recents.filter((source) => !quickIds.has(`${source.type}:${source.id}`))];
  return <SourceGrid items={items} selected={selected} onSelect={onSelect} />;
}

/* -------------------------------- Em alta -------------------------------- */

interface Trending {
  artists: Source[];
  playlists: Source[];
}

async function fetchTrending(): Promise<Trending> {
  const [artists, playlists] = await Promise.allSettled([getTrendingArtists(), getTrendingPlaylists()]);
  if (artists.status === 'rejected' && playlists.status === 'rejected') throw new Error('TRENDING_FAILED');
  return {
    artists: artists.status === 'fulfilled' ? artists.value : [],
    playlists: playlists.status === 'fulfilled' ? playlists.value : [],
  };
}

let trendingTask: Promise<Trending> | null = null;

function loadTrending(): Promise<Trending> {
  trendingTask ??= fetchTrending().catch((error) => {
    trendingTask = null;
    throw error;
  });
  return trendingTask;
}

/** Começa a busca de em alta antes de abrir a categoria. */
export function prefetchTrending(): void {
  void loadTrending().catch(() => undefined);
}

/** Limpa o cache de em alta. Usado nos testes. */
export function resetTrendingCache(): void {
  trendingTask = null;
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="mt-5 mb-2 font-display text-xl font-bold text-white text-outline">{children}</h3>;
}

export function TrendingPanel({ selected, onSelect, excludeArtists = false }: ListProps & { excludeArtists?: boolean }) {
  const { t } = useLanguage();
  const state = useLoad(loadTrending);
  const topHits = useMemo<Source[]>(() => [{ id: '0', type: 'chart', name: t('topHits'), emoji: '🔝' }], [t]);

  return (
    <Loading state={state}>
      {({ artists, playlists }) => (
        <div>
          <SourceGrid items={topHits} selected={selected} onSelect={onSelect} />
          {!excludeArtists && artists.length > 0 && (
            <>
              <SectionTitle>{t('pickTrendingArtists')}</SectionTitle>
              <SourceGrid items={artists} selected={selected} onSelect={onSelect} />
            </>
          )}
          {playlists.length > 0 && (
            <>
              <SectionTitle>{t('pickTrendingPlaylists')}</SectionTitle>
              <SourceGrid items={playlists} selected={selected} onSelect={onSelect} />
            </>
          )}
        </div>
      )}
    </Loading>
  );
}

/* ------------------------------ Meu DNA ---------------------------------- */

interface DnaProps extends ListProps {
  taste: MusicTaste;
  onOpenProfile: () => void;
}

export function DnaPanel({ taste, selected, onSelect, onOpenProfile, excludeArtists = false }: DnaProps & { excludeArtists?: boolean }) {
  const { t } = useLanguage();
  const favorites = [
    ...(excludeArtists ? [] : taste.favoriteArtists.slice(0, 30)),
    ...taste.favoriteGenres.slice(0, 10),
  ];

  if (favorites.length === 0) {
    return (
      <Message>
        <EmptyState
          icon="💜"
          title={t('pickDnaEmptyTitle')}
          hint={t('pickDnaEmptyHint')}
          action={
            <Button variant="pink" onClick={onOpenProfile}>
              {t('customizeMusicDnaBtn')}
            </Button>
          }
        />
      </Message>
    );
  }

  const mix: Source = { id: 'mix', type: 'dna', name: t('pickDnaMix'), emoji: '💜' };
  return <SourceGrid items={[mix, ...favorites]} selected={selected} onSelect={onSelect} />;
}

/* ------------------------------- Recentes -------------------------------- */

export function RecentsPanel({ selected, onSelect, excludeArtists = false }: ListProps & { excludeArtists?: boolean }) {
  const { t } = useLanguage();
  const [recents] = useState<Source[]>(() => getRecents().filter((source) => !(excludeArtists && source.type === 'artist')));

  if (recents.length === 0) {
    return (
      <Message>
        <EmptyState icon="🕘" title={t('tabRecent')} hint={t('noRecents')} />
      </Message>
    );
  }
  return <SourceGrid items={recents} selected={selected} onSelect={onSelect} />;
}

/* ------------------------------- Aleatorio ------------------------------- */

interface RandomProps {
  disabled: boolean;
  onStart: (source: Source) => void;
}

export function RandomPanel({ disabled, onStart }: RandomProps) {
  const { t } = useLanguage();
  const surprise: Source = { id: 'random', type: 'random', name: t('surprise'), emoji: '🎲' };

  return (
    <Message>
      <div className="flex flex-col items-center gap-4 py-6 text-center">
        <div aria-hidden="true" className="text-7xl leading-none">
          🎲
        </div>
        <p className="text-base font-bold opacity-70 max-w-xs">{t('surpriseDesc')}</p>
        <Button variant="pink" size="xl" block disabled={disabled} onClick={() => onStart(surprise)}>
          {t('surprise')}
        </Button>
      </div>
    </Message>
  );
}
