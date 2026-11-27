import { useEffect, useMemo, useState } from 'react';
import { Source } from '../../types/game';
import { DECADE_IDS, getGenres, getTrendingArtists } from '../../services/music';
import { getRecents } from '../../storage/progress';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import type { TranslationKey } from '../../i18n/translations';
import Search from '../Search';
import LoadingSpinner from '../LoadingSpinner';
import PagedGrid from './PagedGrid';

type Tab = 'search' | 'dna' | 'genres' | 'decades' | 'trending' | 'random' | 'recent';

const TABS: { id: Tab; icon: string; label: TranslationKey }[] = [
  { id: 'search', icon: '🔎', label: 'tabSearch' },
  { id: 'dna', icon: '💜', label: 'tabMusicDna' },
  { id: 'genres', icon: '🎸', label: 'tabGenres' },
  { id: 'decades', icon: '📻', label: 'tabDecades' },
  { id: 'trending', icon: '📈', label: 'tabTrending' },
  { id: 'random', icon: '🎲', label: 'tabRandom' },
  { id: 'recent', icon: '🕘', label: 'tabRecent' },
];

const DECADE_EMOJI: Record<string, string> = { '80': '🕺', '90': '📼', '00': '💿', '10': '📱' };

interface Props {
  selected: Source | null;
  onSelect: (source: Source) => void;
}

function Tile({
  source,
  active,
  onClick,
  subtitle,
}: {
  source: Source;
  active: boolean;
  onClick: () => void;
  subtitle?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`w-full h-full flex items-center gap-2.5 px-2 rounded-xl border text-left transition-all hover:-translate-y-0.5 active:scale-[0.98] ${
        active
          ? 'bg-[#4ff4f920] border-[#4ff4f9] shadow-[0_0_12px_rgba(79,244,249,0.25)]'
          : 'bg-[#ffffff08] border-[#ffffff12] hover:bg-[#ffffff12] hover:border-[#4ff4f960]'
      }`}
    >
      {source.image ? (
        <img src={source.image} alt="" className="w-[2.7rem] h-[2.7rem] rounded-lg object-cover flex-shrink-0" loading="lazy" />
      ) : (
        <div className="w-[2.7rem] h-[2.7rem] rounded-lg bg-[#ffffff10] flex items-center justify-center text-xl flex-shrink-0">
          {source.emoji ?? '♪'}
        </div>
      )}
      <div className="min-w-0">
        <div className="font-semibold text-white truncate text-sm">{source.name}</div>
        {subtitle && <div className="text-xs text-[#ffffff70] truncate">{subtitle}</div>}
      </div>
    </button>
  );
}

export default function SourcePicker({ selected, onSelect }: Props) {
  const { t } = useLanguage();
  const { taste } = useAuth();
  const [tab, setTab] = useState<Tab>('search');
  const [genres, setGenres] = useState<Source[] | null>(null);
  const [trending, setTrending] = useState<Source[] | null>(null);
  const [loadingTab, setLoadingTab] = useState(false);
  const [failedTab, setFailedTab] = useState(false);
  const [recents, setRecents] = useState<Source[]>([]);

  useEffect(() => {
    if (tab === 'recent') setRecents(getRecents());
  }, [tab]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setFailedTab(false);
      if (tab === 'genres' && !genres) {
        setLoadingTab(true);
        try {
          const list = await getGenres();
          if (!cancelled) setGenres(list);
        } catch {
          if (!cancelled) setFailedTab(true);
        } finally {
          if (!cancelled) setLoadingTab(false);
        }
      }
      if (tab === 'trending' && !trending) {
        setLoadingTab(true);
        try {
          const list = await getTrendingArtists();
          if (!cancelled) setTrending(list);
        } catch {
          if (!cancelled) setFailedTab(true);
        } finally {
          if (!cancelled) setLoadingTab(false);
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [tab, genres, trending]);

  const decades = useMemo<Source[]>(
    () =>
      DECADE_IDS.map((id) => ({
        id,
        type: 'decade' as const,
        name: t(`decade_${id}` as TranslationKey),
        emoji: DECADE_EMOJI[id],
      })),
    [t]
  );

  const topHits: Source = useMemo(
    () => ({ id: '0', type: 'chart', name: t('topHits'), emoji: '🔝' }),
    [t]
  );
  const surprise: Source = useMemo(
    () => ({ id: 'random', type: 'random', name: t('surprise'), emoji: '🎲' }),
    [t]
  );

  const isActive = (source: Source) => selected?.type === source.type && selected.id === source.id;

  const subtitleFor = (source: Source): string | undefined => {
    switch (source.type) {
      case 'artist':
        return t('selectedArtist');
      case 'playlist':
        return t('selectedPlaylist');
      case 'genre':
        return t('tabGenres');
      case 'chart':
        return t('topHitsDesc');
      case 'random':
        return t('surpriseDesc');
      default:
        return undefined;
    }
  };

  const renderGrid = (items: Source[]) => (
    <PagedGrid
      items={items}
      getKey={(s) => `${s.type}-${s.id}`}
      renderItem={(source) => (
        <Tile source={source} active={isActive(source)} onClick={() => onSelect(source)} subtitle={subtitleFor(source)} />
      )}
    />
  );

  const spinner = (
    <div className="flex justify-center py-6">
      <LoadingSpinner size="small" />
    </div>
  );

  return (
    <div className="h-full min-h-0 flex flex-col">
      <div className="flex flex-wrap gap-1.5 mb-3 shrink-0" role="tablist">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-all ${
              tab === item.id
                ? 'bg-[#4ff4f9] text-[#0f1729] border-[#4ff4f9]'
                : 'bg-[#ffffff08] text-[#ffffffb0] border-[#ffffff15] hover:bg-[#ffffff14]'
            }`}
          >
            <span aria-hidden="true">{item.icon}</span> {t(item.label)}
          </button>
        ))}
      </div>

      <div role="tabpanel" className="flex-1 min-h-0">
        {tab === 'search' && (
          <div>
            <Search onSelect={onSelect} includePlaylist />
            <p className="mt-2 text-xs text-[#ffffff70]">{t('searchHint')}</p>
          </div>
        )}

        {tab === 'dna' &&
          (taste.favoriteArtists.length + taste.favoriteGenres.length === 0 ? (
            <p className="text-[#ffffff70] text-sm">{t('noFavoritesYet')}</p>
          ) : (
            renderGrid([...taste.favoriteArtists, ...taste.favoriteGenres])
          ))}

        {tab === 'genres' &&
          (loadingTab ? spinner : failedTab || !genres ? <p className="text-red-400 text-sm">{t('searchError')}</p> : renderGrid(genres))}

        {tab === 'decades' && renderGrid(decades)}

        {tab === 'trending' &&
          (loadingTab ? (
            spinner
          ) : failedTab ? (
            <p className="text-red-400 text-sm">{t('searchError')}</p>
          ) : (
            renderGrid([topHits, ...(trending ?? [])])
          ))}

        {tab === 'random' && renderGrid([surprise])}

        {tab === 'recent' &&
          (recents.length === 0 ? <p className="text-[#ffffff70] text-sm">{t('noRecents')}</p> : renderGrid(recents))}
      </div>

      <div
        className={`shrink-0 mt-3 p-2 rounded-xl border flex items-center gap-2.5 min-h-[3.4rem] ${
          selected ? 'bg-[#4ff4f910] border-[#4ff4f940]' : 'bg-[#ffffff05] border-dashed border-[#ffffff20]'
        }`}
      >
        {selected ? (
          <>
            {selected.image ? (
              <img src={selected.image} alt="" className="w-[2.4rem] h-[2.4rem] rounded-lg object-cover" />
            ) : (
              <div className="w-[2.4rem] h-[2.4rem] rounded-lg bg-[#ffffff10] flex items-center justify-center text-xl">
                {selected.emoji ?? '♪'}
              </div>
            )}
            <div className="min-w-0">
              <div className="text-xs text-[#4ff4f9]">{t('selectedSource')}</div>
              <div className="font-semibold text-white truncate text-sm">{selected.name}</div>
            </div>
          </>
        ) : (
          <span className="text-sm text-[#ffffff70] px-1">{t('pickSourceFirst')}</span>
        )}
      </div>
    </div>
  );
}
