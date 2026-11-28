import { useEffect, useState } from 'react';
import { Source } from '../../types/game';
import type { MusicTaste } from '../../types/online';
import { searchArtists, searchPlaylists } from '../../services/music';
import TypeSearch from './TypeSearch';
import { useLanguage } from '../../context/LanguageContext';
import type { TranslationKey } from '../../i18n/translations';
import LoadingSpinner from '../LoadingSpinner';
import { Button, Card, ScreenHeader } from '../ui';
import SearchPanel from './SearchPanel';
import SettingsModal from './SettingsModal';
import { SourceThumb } from './SourceGrid';
import { DnaPanel, GenresPanel, RandomPanel, RecentsPanel, SuggestionsPanel, TrendingPanel } from './SourceLists';
import type { StoredPrefs } from './prefs';

type Category = 'artist' | 'genre' | 'playlist' | 'dna' | 'suggestions' | 'trending' | 'recent' | 'random';

const TYPE_HINTS: Record<Category, TranslationKey> = {
  artist: 'typeHint_artist',
  genre: 'typeHint_genre',
  playlist: 'typeHint_playlist',
  dna: 'typeHint_dna',
  suggestions: 'typeHint_suggestions',
  trending: 'typeHint_trending',
  recent: 'typeHint_recent',
  random: 'typeHint_random',
};

const CATEGORIES: { id: Category; icon: string; label: TranslationKey; color: string }[] = [
  { id: 'artist', icon: '🎤', label: 'selectedArtist', color: 'bg-candy-pink text-white' },
  { id: 'genre', icon: '🎸', label: 'tabGenres', color: 'bg-candy-blue text-ink' },
  { id: 'playlist', icon: '📀', label: 'selectedPlaylist', color: 'bg-candy-green text-ink' },
  { id: 'dna', icon: '💜', label: 'tabMusicDna', color: 'bg-grape-400 text-white' },
  { id: 'suggestions', icon: '✨', label: 'tabSuggestions', color: 'bg-candy-orange text-ink' },
  { id: 'trending', icon: '🔥', label: 'tabTrending', color: 'bg-candy-red text-white' },
  { id: 'recent', icon: '🕘', label: 'tabRecent', color: 'bg-candy-mint text-ink' },
  { id: 'random', icon: '🎲', label: 'tabRandom', color: 'bg-candy-yellow text-ink' },
];

interface Props {
  prefs: StoredPrefs;
  onPrefsChange: (patch: Partial<StoredPrefs>) => void;
  taste: MusicTaste;
  isLoading: boolean;
  /** Sala privada online: confirma a escolha sem iniciar uma partida local. */
  room?: boolean;
  /** Dentro da tela inicial: sem cabecalho proprio e sem modal de ajustes. */
  embedded?: boolean;
  initialSource?: Source | null;
  onBack: () => void;
  onConfirm: (source: Source) => void;
  onOpenProfile: () => void;
}

/** Tela cheia "Escolher musica": 8 categorias, lista da categoria, barra inferior com JOGAR! e ajustes. */
export default function MusicPicker({
  prefs,
  onPrefsChange,
  taste,
  isLoading,
  room = false,
  embedded = false,
  initialSource = null,
  onBack,
  onConfirm,
  onOpenProfile,
}: Props) {
  const { t } = useLanguage();
  const [category, setCategory] = useState<Category | null>(null);
  const [selected, setSelected] = useState<Source | null>(initialSource);
  const [showSettings, setShowSettings] = useState(false);
  const [searchingAll, setSearchingAll] = useState(false);

  const hideArtists = prefs.mode === 'artist';
  const categories = hideArtists ? CATEGORIES.filter((item) => item.id !== 'artist') : CATEGORIES;
  const current = categories.find((item) => item.id === category);
  const searching = category === 'artist' || category === 'playlist';

  const pick = (source: Source) => {
    if (room) {
      if (!isLoading) onConfirm(source);
      return;
    }
    setSelected(source);
  };

  useEffect(() => {
    if (!hideArtists) return;
    if (category === 'artist') setCategory(null);
    if (selected?.type === 'artist') setSelected(null);
  }, [hideArtists, category, selected]);

  const renderCategory = () => {
    switch (category) {
      case 'artist':
        return (
          <SearchPanel
            search={searchArtists}
            placeholder={t('pickSearchArtist')}
            selected={selected}
            onSelect={pick}
          />
        );
      case 'playlist':
        return (
          <SearchPanel
            search={searchPlaylists}
            placeholder={t('pickSearchPlaylist')}
            selected={selected}
            onSelect={pick}
          />
        );
      case 'genre':
        return <GenresPanel selected={selected} onSelect={pick} />;
      case 'suggestions':
        return <SuggestionsPanel selected={selected} onSelect={pick} excludeArtists={hideArtists} />;
      case 'trending':
        return <TrendingPanel selected={selected} onSelect={pick} excludeArtists={hideArtists} />;
      case 'dna':
        return (
          <DnaPanel
            taste={taste}
            selected={selected}
            onSelect={pick}
            onOpenProfile={onOpenProfile}
            excludeArtists={hideArtists}
          />
        );
      case 'recent':
        return <RecentsPanel selected={selected} onSelect={pick} excludeArtists={hideArtists} />;
      default:
        return <RandomPanel disabled={isLoading} onStart={onConfirm} />;
    }
  };

  return (
    <div className={`flex w-full flex-col ${embedded ? 'xl:h-full xl:min-h-0 xl:flex-1' : 'mx-auto h-full min-h-0 max-w-6xl flex-1'}`}>
      {!embedded && (
        <ScreenHeader
          title={current ? t(current.label) : t('stepSource')}
          backLabel={t('back')}
          onBack={() => (category ? setCategory(null) : onBack())}
        />
      )}
      {embedded && (
        <div className="mb-2 flex items-center gap-2">
          {category && (
            <Button variant="light" size="sm" onClick={() => setCategory(null)}>
              {t('back')}
            </Button>
          )}
          <h2 className="font-display text-xl font-bold text-white text-outline">
            {current ? t(current.label) : t('stepSource')}
          </h2>
        </div>
      )}

      <div className={`flex flex-col px-1 pb-1 ${embedded ? 'xl:min-h-0 xl:flex-1' : 'min-h-0 px-3 sm:px-5'} ${searching || !embedded ? 'scroll-y' : ''}`}>
        {current ? (
          renderCategory()
        ) : (
          <>
            <TypeSearch
              selected={selected}
              onSelect={pick}
              onActive={setSearchingAll}
              excludeArtists={hideArtists}
            />
            {!searchingAll && (
              <>
                <div className="grid grid-cols-2 content-start gap-1.5 sm:min-h-0 sm:flex-1 sm:grid-cols-4 sm:[grid-template-rows:repeat(2,minmax(min-content,1fr))] xl:[@media(min-height:640px)]:h-full">
                  {categories.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-label={t(item.label)}
                      title={t(TYPE_HINTS[item.id])}
                      onClick={() => setCategory(item.id)}
                      className={`flex min-h-[4.75rem] flex-col items-center justify-center gap-0.5 rounded-2xl border-[3px] border-ink p-1.5 text-center shadow-pop-sm active:translate-y-[2px] active:shadow-none sm:h-full ${item.color}`}
                    >
                      <span aria-hidden="true" className="text-[clamp(1.15rem,2.4vh,1.7rem)] leading-none">
                        {item.icon}
                      </span>
                      <span className="font-display text-[clamp(0.75rem,1.6vh,0.95rem)] font-bold leading-tight text-balance">
                        {t(item.label)}
                      </span>
                      <span className="text-balance text-[clamp(0.65rem,1.35vh,0.8rem)] font-semibold leading-snug opacity-90">
                        {t(TYPE_HINTS[item.id])}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>

      {selected && !room && (
        <div className="shrink-0 px-3 sm:px-5 pb-3 pt-1">
          <Card tone="white" className="!p-2.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-3 min-w-0 sm:flex-1">
              <SourceThumb source={selected} />
              <div className="min-w-0">
                <div className="text-xs font-bold opacity-60">{t('selectedSource')}</div>
                <div className="font-display text-base font-semibold leading-tight truncate">{selected.name}</div>
              </div>
            </div>
            <div className="flex gap-2">
              {!embedded && (
                <Button variant="light" icon="⚙️" onClick={() => setShowSettings(true)}>
                  {t('pickAdjust')}
                </Button>
              )}
              <Button
                variant="primary"
                size="lg"
                className="flex-1 sm:flex-none sm:min-w-[10rem]"
                disabled={isLoading}
                onClick={() => onConfirm(selected)}
              >
                {isLoading ? <LoadingSpinner size="small" /> : room ? t('pickUseForRoom') : t('pickPlay')}
              </Button>
            </div>
          </Card>
        </div>
      )}

      {!embedded && (
        <SettingsModal
          open={showSettings}
          onClose={() => setShowSettings(false)}
          prefs={prefs}
          onChange={onPrefsChange}
          room={room}
        />
      )}
    </div>
  );
}
