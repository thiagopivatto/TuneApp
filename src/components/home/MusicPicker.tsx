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
import { DnaPanel, GenresPanel, prefetchTrending, RandomPanel, RecentsPanel, SuggestionsPanel, TrendingPanel } from './SourceLists';
import type { StoredPrefs } from './prefs';
import { COUNTRIES, countryFlag, countryName } from '../../data/countries';
import { LANGUAGES, SCREEN_KINDS } from '../../data/origins';
import { SourceInfoProvider } from './sourceInfo';
import { playUiClick } from '../../utils/uiSound';

type Category =
  | 'artist'
  | 'genre'
  | 'playlist'
  | 'dna'
  | 'suggestions'
  | 'trending'
  | 'recent'
  | 'random'
  | 'decade'
  | 'country'
  | 'screens'
  | 'language';

const TYPE_HINTS: Record<Category, TranslationKey> = {
  artist: 'typeHint_artist',
  genre: 'typeHint_genre',
  playlist: 'typeHint_playlist',
  dna: 'typeHint_dna',
  suggestions: 'typeHint_suggestions',
  trending: 'typeHint_trending',
  recent: 'typeHint_recent',
  random: 'typeHint_random',
  decade: 'typeHint_recent',
  country: 'typeHint_genre',
  screens: 'typeHint_genre',
  language: 'typeHint_genre',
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
  { id: 'decade', icon: '📅', label: 'tabDecades', color: 'bg-white text-ink' },
  { id: 'country', icon: '🌎', label: 'tabCountries', color: 'bg-candy-blue text-ink' },
  { id: 'screens', icon: '🎬', label: 'tabSoundtracks', color: 'bg-candy-pink text-white' },
  { id: 'language', icon: '🗣️', label: 'tabLanguages', color: 'bg-candy-green text-ink' },
];

const GROUPS: { title: TranslationKey; ids: Category[] }[] = [
  { title: 'groupSearch', ids: ['artist', 'genre', 'playlist'] },
  { title: 'groupForYou', ids: ['dna', 'suggestions', 'recent'] },
  { title: 'groupDiscover', ids: ['trending', 'random', 'screens'] },
  { title: 'groupWorld', ids: ['decade', 'country', 'language'] },
];

const DECADES = [
  { id: '50', name: '1950s' },
  { id: '60', name: '1960s' },
  { id: '70', name: '1970s' },
  { id: '80', name: '1980s' },
  { id: '90', name: '1990s' },
  { id: '00', name: '2000s' },
  { id: '10', name: '2010s' },
  { id: '20', name: '2020s' },
];

interface Props {
  /** Campo de busca grande, para a tela inicial larga. */
  searchLarge?: boolean;
  prefs: StoredPrefs;
  onPrefsChange: (patch: Partial<StoredPrefs>) => void;
  taste: MusicTaste;
  isLoading: boolean;
  /** Sala privada online: confirma a escolha sem iniciar uma partida local. */
  room?: boolean;
  /** No passo a passo a escolha fica marcada e a lista continua na tela. */
  deferConfirm?: boolean;
  onSourceChange?: (source: Source | null) => void;
  /** Dentro da tela inicial: sem cabecalho proprio e sem modal de ajustes. */
  embedded?: boolean;
  initialSource?: Source | null;
  onBack?: () => void;
  onConfirm: (source: Source) => void;
  onOpenProfile: () => void;
  /** Na home solo, com a fonte já escolhida, some a busca e as categorias. */
  collapsed?: boolean;
}

/** Tela cheia "Escolher musica": 8 categorias, lista da categoria, barra inferior com JOGAR! e ajustes. */
export default function MusicPicker({
  searchLarge = false,
  prefs,
  onPrefsChange,
  taste,
  isLoading,
  room = false,
  deferConfirm = false,
  onSourceChange,
  embedded = false,
  initialSource = null,
  onBack,
  onConfirm,
  onOpenProfile,
  collapsed = false,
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
  const [infoSource, setInfoSource] = useState<Source | null>(null);
  const [searchToken, setSearchToken] = useState(0);

  const pick = (source: Source) => {
    playUiClick();
    setCategory(null);
    setSearchToken((token) => token + 1);
    if (room && !deferConfirm) {
      if (!isLoading) onConfirm(source);
      return;
    }
    setSelected(source);
    onSourceChange?.(source);
    if (deferConfirm) onConfirm(source);
  };

  useEffect(() => {
    prefetchTrending();
  }, []);

  useEffect(() => {
    if (!hideArtists) return;
    if (category === 'artist') setCategory(null);
    if (selected?.type === 'artist') {
      setSelected(null);
      onSourceChange?.(null);
    }
  }, [hideArtists, category, selected, onSourceChange]);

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
      case 'decade':
        return (
          <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto">
            {DECADES.map((decade) => {
              const source = { id: decade.id, type: 'decade' as const, name: decade.name, emoji: '📅' };
              return (
                <div key={decade.id} className="relative">
                  <button
                    type="button"
                    onClick={() => pick(source)}
                    className="w-full rounded-2xl border-[3px] border-ink bg-white px-3 py-3 pr-9 text-left font-bold text-ink"
                  >
                    {decade.name}
                  </button>
                  <button
                    type="button"
                    aria-label={t('sourceDetails')}
                    onClick={() => setInfoSource(source)}
                    className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-ink bg-white text-[10px] font-bold text-ink"
                  >
                    i
                  </button>
                </div>
              );
            })}
          </div>
        );
      case 'country':
        return (
          <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto">
            {COUNTRIES.map((country) => {
              const label = countryName(country.code);
              const source = {
                id: `geo:${country.code.toLowerCase()}`,
                type: 'genre' as const,
                name: label,
                emoji: countryFlag(country.code),
              };
              return (
                <div key={country.code} className="relative">
                  <button
                    type="button"
                    onClick={() => pick(source)}
                    className="w-full rounded-2xl border-[3px] border-ink bg-white px-3 py-3 pr-9 text-left text-sm font-bold text-ink"
                  >
                    {countryFlag(country.code)} {label}
                  </button>
                  <button
                    type="button"
                    aria-label={t('sourceDetails')}
                    onClick={() => setInfoSource(source)}
                    className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-ink bg-white text-[10px] font-bold text-ink"
                  >
                    i
                  </button>
                </div>
              );
            })}
          </div>
        );
      case 'screens':
        return (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {SCREEN_KINDS.map((kind) => {
              const source = { id: `screen:${kind.id}`, type: 'genre' as const, name: t(kind.label), emoji: kind.emoji };
              return (
                <div key={kind.id} className="relative">
                  <button
                    type="button"
                    onClick={() => pick(source)}
                    className="w-full rounded-2xl border-[3px] border-ink bg-white px-3 py-4 pr-9 text-left font-bold text-ink"
                  >
                    {kind.emoji} {t(kind.label)}
                  </button>
                  <button
                    type="button"
                    aria-label={t('sourceDetails')}
                    onClick={() => setInfoSource(source)}
                    className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-ink bg-white text-[10px] font-bold text-ink"
                  >
                    i
                  </button>
                </div>
              );
            })}
          </div>
        );
      case 'language':
        return (
          <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto">
            {LANGUAGES.map((language) => {
              const source = { id: `lang:${language.code}`, type: 'genre' as const, name: language.name, emoji: language.emoji };
              return (
                <div key={language.code} className="relative">
                  <button
                    type="button"
                    onClick={() => pick(source)}
                    className="w-full rounded-2xl border-[3px] border-ink bg-white px-3 py-3 pr-9 text-left text-sm font-bold text-ink"
                  >
                    {language.emoji} {language.name}
                  </button>
                  <button
                    type="button"
                    aria-label={t('sourceDetails')}
                    onClick={() => setInfoSource(source)}
                    className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-ink bg-white text-[10px] font-bold text-ink"
                  >
                    i
                  </button>
                </div>
              );
            })}
          </div>
        );
      default:
        return (
          <RandomPanel
            disabled={isLoading}
            onStart={deferConfirm ? pick : onConfirm}
          />
        );
    }
  };

  if (collapsed) return null;

  return (
    <SourceInfoProvider mode={prefs.mode} source={infoSource} onOpen={setInfoSource} onClose={() => setInfoSource(null)}>
    <div className={`flex w-full flex-col ${embedded ? 'xl:h-full xl:min-h-0 xl:flex-1' : 'mx-auto h-full min-h-0 max-w-6xl flex-1'}`}>
      {!embedded && (
        <ScreenHeader
          title={current ? t(current.label) : t('stepSource')}
          backLabel={t('back')}
          onBack={() => (category ? setCategory(null) : onBack?.())}
        />
      )}
      {embedded && !deferConfirm && (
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
      {embedded && deferConfirm && category && (
        <Button variant="light" size="sm" onClick={() => setCategory(null)} className="mb-2 self-start">
          {t('stepSource')}
        </Button>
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
              resetToken={searchToken}
              large={searchLarge}
            />
            {!searchingAll && (
              <>
                <div className="flex flex-col gap-2">
                  {GROUPS.map((group) => (
                    <div key={group.title} className="min-w-0">
                      <p className="mb-1 text-xs font-bold text-white/80">{t(group.title)}</p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {categories
                          .filter((item) => group.ids.includes(item.id))
                          .map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              aria-label={t(item.label)}
                              title={t(TYPE_HINTS[item.id])}
                              onClick={() => setCategory(item.id)}
                              className={`flex min-h-[4.25rem] flex-col items-center justify-center gap-0.5 rounded-2xl border-[3px] border-ink p-1.5 text-center shadow-pop-sm lg:min-h-[3.5rem] xl:min-h-[4.25rem] ${item.color}`}
                            >
                              <span aria-hidden="true" className="text-lg leading-none">
                                {item.icon}
                              </span>
                              <span className="font-display text-xs font-bold leading-tight">{t(item.label)}</span>
                            </button>
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>

      {selected && !room && !deferConfirm && (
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
                {isLoading ? <LoadingSpinner size="small" /> : t('pickPlay')}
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
    </SourceInfoProvider>
  );
}
