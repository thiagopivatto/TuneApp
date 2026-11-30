import { useEffect, useState } from 'react';
import { GameMode, Source } from '../../types/game';
import { getBaseTimeLimit } from '../../game/rules';
import { getTracksForSource } from '../../services/music';
import { useLanguage } from '../../context/LanguageContext';
import LoadingSpinner from '../LoadingSpinner';
import { Modal } from '../ui';

interface Props {
  source: Source;
  mode: GameMode;
  onClose: () => void;
}

/** Nome, tipo, tempo da rodada e algumas faixas da escolha. */
export default function SourceDetails({ source, mode, onClose }: Props) {
  const { t } = useLanguage();
  const [titles, setTitles] = useState<string[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const seconds = Math.round(getBaseTimeLimit(mode, 'medium') / 1000);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void getTracksForSource(source, mode)
      .then((loaded) => {
        if (!active) return;
        setCount(loaded.tracks.length);
        setTitles(loaded.tracks.map((track) => track.title));
      })
      .catch(() => {
        if (!active) return;
        setCount(0);
        setTitles([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [source, mode]);

  return (
    <Modal open onClose={onClose} title={t('sourceDetails')}>
      <p className="font-display text-xl font-bold">{source.name}</p>
      <p className="text-sm font-semibold opacity-70">
        {source.type} · {seconds}s · {t('sourceTrackCount', { n: count })}
      </p>
      {loading ? (
        <div className="mt-3 flex items-center gap-2" role="status">
          <LoadingSpinner size="small" />
          <p className="text-sm font-semibold">{t('loading')}</p>
        </div>
      ) : titles.length === 0 ? (
        <p className="mt-2 text-sm font-semibold">{t('sourceDetailsEmpty')}</p>
      ) : (
        <ul className="mt-2 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
          {titles.map((title, index) => (
            <li key={`${index}-${title}`} className="text-sm font-bold">
              {title}
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
