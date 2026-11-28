import { ChangeEvent } from 'react';
import { useVolume } from '../context/VolumeContext';
import { useLanguage } from '../context/LanguageContext';

/** Barra de volume sempre visivel, com mudo em um clique. */
export default function VolumeControl() {
  const { volume, isMuted, setVolume, setIsMuted } = useVolume();
  const { t } = useLanguage();

  const handleVolumeChange = (event: ChangeEvent<HTMLInputElement>) => {
    const newVolume = parseInt(event.target.value, 10);
    setVolume(newVolume);
    setIsMuted(newVolume === 0);
  };

  const toggleMute = () => {
    if (isMuted) {
      setIsMuted(false);
      if (volume === 0) setVolume(50);
    } else {
      setIsMuted(true);
    }
  };

  const displayVolume = isMuted ? 0 : volume;
  const silent = isMuted || volume === 0;

  return (
    <div className="flex w-[8.25rem] shrink-0 items-center gap-1.5">
      <button
        type="button"
        onClick={toggleMute}
        aria-label={t('volume')}
        aria-pressed={silent}
        className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-white/40 text-base leading-none ${
          silent ? 'bg-candy-red' : 'bg-white/15'
        }`}
      >
        <span aria-hidden="true">{silent ? '🔇' : '🔊'}</span>
      </button>

      <input
        type="range"
        min="0"
        max="100"
        value={displayVolume}
        onChange={handleVolumeChange}
        aria-label={t('volume')}
        className="h-8 min-w-0 flex-1 cursor-pointer accent-candy-yellow"
      />

      <span className="min-w-[4ch] text-right text-[11px] font-bold tabular-nums text-white/80">
        {displayVolume}%
      </span>
    </div>
  );
}
