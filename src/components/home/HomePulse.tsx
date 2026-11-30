import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { findActiveMatch, type ActiveMatch } from '../../services/social';

interface Props {
  onResume: (match: ActiveMatch) => void;
}

/** Continuar só uma partida que está em jogo ou carregando a rodada. */
export default function HomePulse({ onResume }: Props) {
  const auth = useAuth();
  const { t } = useLanguage();
  const [active, setActive] = useState<ActiveMatch | null>(null);

  useEffect(() => {
    if (!auth.actorKey || auth.isGuest) return;
    let cancelled = false;
    void findActiveMatch(auth.actorKey).then((match) => {
      if (!cancelled && match) setActive(match);
    });
    return () => {
      cancelled = true;
    };
  }, [auth.actorKey, auth.isGuest]);

  if (!active) return null;

  return (
    <button
      type="button"
      onClick={() => onResume(active)}
      className="rounded-2xl border-[3px] border-ink bg-candy-yellow px-3 py-2 text-left text-ink shadow-pop-sm"
    >
      <span className="block font-display text-lg font-bold">{t('socialResume')}</span>
      <span className="block text-xs font-semibold">{t('socialResumeHint')}</span>
    </button>
  );
}
