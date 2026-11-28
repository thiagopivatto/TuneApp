import { Source } from '../../types/game';
import { useLanguage } from '../../context/LanguageContext';

interface Props {
  items: Source[];
  selected: Source | null;
  onSelect: (source: Source) => void;
}

export const sourceKey = (source: Source) => `${source.type}:${source.id}`;

/** Miniatura quadrada: capa/foto quando existe, senao o emoji da fonte. */
export function SourceThumb({ source, size = 'md' }: { source: Source; size?: 'md' | 'lg' }) {
  const box = size === 'lg' ? 'w-14 h-14 text-3xl' : 'w-12 h-12 text-2xl';
  return source.image ? (
    <img
      src={source.image}
      alt=""
      loading="lazy"
      className={`${box} shrink-0 rounded-2xl border-2 border-ink object-cover`}
    />
  ) : (
    <span
      aria-hidden="true"
      className={`${box} shrink-0 rounded-2xl border-2 border-ink bg-grape-100 flex items-center justify-center leading-none`}
    >
      {source.emoji ?? '♪'}
    </span>
  );
}

/** Grade responsiva de fontes (artistas, playlists, generos...). Tocar seleciona. */
export default function SourceGrid({ items, selected, onSelect }: Props) {
  const { t } = useLanguage();

  const subtitleFor = (source: Source): string | null => {
    switch (source.type) {
      case 'artist':
        return t('selectedArtist');
      case 'playlist':
        return t('selectedPlaylist');
      case 'genre':
        return t('tabGenres');
      case 'chart':
        return t('topHitsDesc');
      case 'dna':
        return t('tabMusicDna');
      default:
        return null;
    }
  };

  return (
    <ul className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
      {items.map((source) => {
        const active = selected !== null && sourceKey(selected) === sourceKey(source);
        const subtitle = subtitleFor(source);
        return (
          <li key={sourceKey(source)}>
            <button
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(source)}
              className={`w-full min-h-[4rem] p-2 flex items-center gap-3 text-left rounded-3xl border-[3px] border-ink shadow-pop-sm transition-all active:translate-y-[3px] active:shadow-none ${
                active ? 'bg-candy-yellow text-ink' : 'bg-white text-ink hover:bg-grape-50'
              }`}
            >
              <SourceThumb source={source} />
              <span className="min-w-0 flex-1">
                <span className="block font-display text-base font-semibold leading-tight truncate">
                  {source.name}
                </span>
                {subtitle && (
                  <span className="mt-1 inline-flex max-w-full truncate rounded-full bg-grape-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-ink/80">
                    {subtitle}
                  </span>
                )}
              </span>
              {active && (
                <span aria-hidden="true" className="shrink-0 font-display text-xl">
                  ✓
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
