import { useEffect, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { GENRE_FAMILIES, genreSource } from '../../services/genres';
import { searchArtists } from '../../services/music';
import { Source } from '../../types/game';
import { Button } from '../ui';

const MIN_BANDS = 5;

interface Props {
  step: 'styles' | 'bands';
  genres: Source[];
  artists: Source[];
  onGenres: (next: Source[]) => void;
  onArtists: (next: Source[]) => void;
  onNext: () => void;
  onBack: () => void;
  onDone: () => void;
  busy: boolean;
}

function toggle(list: Source[], item: Source): Source[] {
  const key = `${item.type}:${item.id}`;
  const exists = list.some((entry) => `${entry.type}:${entry.id}` === key);
  return exists ? list.filter((entry) => `${entry.type}:${entry.id}` !== key) : [...list, item];
}

/** Duas etapas depois de criar a conta: estilos e, em seguida, pelo menos 5 bandas. */
export default function SignupTaste({
  step,
  genres,
  artists,
  onGenres,
  onArtists,
  onNext,
  onBack,
  onDone,
  busy,
}: Props) {
  const { t } = useLanguage();
  const [catalog, setCatalog] = useState<Source[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (step !== 'bands') return;
    let cancel = false;
    setLoading(true);
    void (async () => {
      const lists = await Promise.all(genres.map((genre) => searchArtists(genre.name).catch(() => [] as Source[])));
      if (cancel) return;
      const seen = new Set<string>();
      const merged: Source[] = [];
      for (const list of lists) {
        for (const artist of list) {
          const key = artist.name.trim().toLowerCase();
          if (!key || seen.has(key)) continue;
          seen.add(key);
          merged.push(artist);
        }
      }
      setCatalog(merged);
      setLoading(false);
    })();
    return () => {
      cancel = true;
    };
  }, [step, genres]);

  const searchMore = async () => {
    const text = query.trim();
    if (text.length < 2) return;
    setLoading(true);
    try {
      const found = await searchArtists(text);
      setCatalog((current) => {
        const seen = new Set(current.map((item) => item.name.trim().toLowerCase()));
        const extra = found.filter((item) => {
          const key = item.name.trim().toLowerCase();
          if (!key || seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        return [...extra, ...current];
      });
    } catch {
      setCatalog((current) => current);
    } finally {
      setLoading(false);
    }
  };

  if (step === 'styles') {
    return (
      <div className="flex flex-col gap-3">
        <div>
          <h3 className="font-display text-lg font-bold">{t('tasteStylesTitle')}</h3>
          <p className="text-xs font-semibold opacity-70">{t('tasteStylesHint')}</p>
        </div>
        <div className="flex max-h-64 flex-wrap gap-1.5 overflow-y-auto">
          {GENRE_FAMILIES.flatMap((family) => family.subs).map((item) => {
            const source = genreSource(item);
            const on = genres.some((entry) => entry.id === source.id && entry.type === 'genre');
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={on}
                onClick={() => onGenres(toggle(genres, source))}
                className={`min-h-10 rounded-full border-[3px] border-ink px-3 text-sm font-bold ${
                  on ? 'bg-candy-yellow' : 'bg-white'
                }`}
              >
                {item.emoji} {item.name}
              </button>
            );
          })}
        </div>
        <Button type="button" variant="pink" size="md" block disabled={genres.length < 1} onClick={onNext}>
          {t('tasteStylesNext')}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h3 className="font-display text-lg font-bold">{t('tasteBandsTitle')}</h3>
        <p className="text-xs font-semibold opacity-70">{t('tasteBandsHint')}</p>
        <p className="text-sm font-bold">{t('tasteBandsCount', { n: artists.length })}</p>
      </div>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void searchMore();
        }}
      >
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('tasteBandsSearch')}
          aria-label={t('tasteBandsSearch')}
          className="h-10 min-w-0 flex-1 rounded-2xl border-[3px] border-ink bg-white px-3 text-sm font-semibold"
        />
        <Button type="submit" variant="blue" size="sm">
          {t('tasteBandsSearch')}
        </Button>
      </form>
      {loading && catalog.length === 0 ? (
        <p className="text-sm font-semibold">{t('tasteBandsLoading')}</p>
      ) : catalog.length === 0 ? (
        <p className="text-sm font-semibold">{t('tasteBandsEmpty')}</p>
      ) : (
        <div className="grid max-h-72 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4">
          {catalog.map((artist) => {
            const on = artists.some((entry) => entry.id === artist.id);
            return (
              <button
                key={artist.id}
                type="button"
                aria-pressed={on}
                onClick={() => onArtists(toggle(artists, artist))}
                className={`flex min-w-0 flex-col gap-1 rounded-2xl border-[3px] border-ink p-1 text-left ${
                  on ? 'bg-candy-yellow' : 'bg-white'
                }`}
              >
                <span className="mx-auto h-14 w-14 overflow-hidden rounded-xl border-2 border-ink bg-grape-100">
                  {artist.image ? (
                    <img src={artist.image} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span aria-hidden="true" className="flex h-full items-center justify-center text-2xl">
                      🎤
                    </span>
                  )}
                </span>
                <span className="line-clamp-2 text-center text-[0.7rem] font-bold leading-tight">{artist.name}</span>
              </button>
            );
          })}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="light" size="md" onClick={onBack}>
          {t('tasteBack')}
        </Button>
        <Button type="button" variant="pink" size="md" disabled={busy || artists.length < MIN_BANDS} onClick={onDone}>
          {busy ? '...' : t('tasteBandsDone')}
        </Button>
      </div>
    </div>
  );
}
