import { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useVolume } from '../context/VolumeContext';
import { useLanguage } from '../context/LanguageContext';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export default function VolumeModal({ isOpen, onClose }: Props) {
  const { volume, isMuted, setVolume, setIsMuted } = useVolume();
  const { t } = useLanguage();

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newVolume = parseInt(e.target.value, 10);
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

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="p-6 rounded-2xl bg-[#0f1729]/95 backdrop-blur-xl border border-[#ffffff15] max-w-md w-full"
          >
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-bold text-white">{t('volumeSettings')}</h2>
              <button
                onClick={onClose}
                aria-label={t('cancel')}
                className="text-[#4ff4f980] hover:text-[#4ff4f9] transition-colors"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="space-y-6">
              <div className="flex items-center gap-4">
                <button
                  onClick={toggleMute}
                  className="text-[#4ff4f9] hover:opacity-80 transition-opacity"
                  aria-label={t('volume')}
                >
                  {isMuted || volume === 0 ? (
                    <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
                    </svg>
                  ) : (
                    <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072M18.364 5.636a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                    </svg>
                  )}
                </button>

                <div className="flex-1">
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={displayVolume}
                    onChange={handleVolumeChange}
                    className="w-full h-2 rounded-lg appearance-none cursor-pointer
                      bg-[#4ff4f940]
                      [&::-webkit-slider-thumb]:appearance-none
                      [&::-webkit-slider-thumb]:w-4
                      [&::-webkit-slider-thumb]:h-4
                      [&::-webkit-slider-thumb]:rounded-full
                      [&::-webkit-slider-thumb]:bg-[#4ff4f9]
                      [&::-webkit-slider-thumb]:cursor-pointer"
                  />
                </div>

                <span className="text-[#4ff4f9] min-w-[4ch] text-right font-mono">{displayVolume}%</span>
              </div>

              <div className="text-[#cbd5e1] text-sm space-y-1">
                <p>{t('volumeDescription')}</p>
                <p>{t('muteDescription')}</p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="w-full mt-8 py-3 px-6 rounded-xl font-bold text-base transition-all duration-300
                bg-gradient-to-r from-[#4ff4f9] to-[#4facff] text-[#0f1729] hover:scale-[1.02]"
            >
              {t('saveSettings')}
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
