import { useVolume } from '../../context/VolumeContext';
import { useLanguage } from '../../context/LanguageContext';

export default function QuickMuteButton() {
  const { volume, isMuted, setVolume, setIsMuted } = useVolume();
  const { t } = useLanguage();
  return (
    <button
      type="button"
      aria-label={t('volume')}
      aria-pressed={isMuted}
      title={isMuted ? t('settingsOff') : t('settingsOn')}
      onClick={() => {
        const nextMuted = !isMuted;
        setIsMuted(nextMuted);
        if (!nextMuted && volume === 0) setVolume(50);
      }}
      className="bento-interactive flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-lg text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70"
    >
      <span aria-hidden="true">{isMuted ? '🔇' : '🔊'}</span>
    </button>
  );
}
