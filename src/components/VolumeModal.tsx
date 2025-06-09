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

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newVolume = parseInt(e.target.value);
    setVolume(newVolume);
    setIsMuted(newVolume === 0);
  };

  const toggleMute = () => {
    setIsMuted(!isMuted);
    if (!isMuted) {
      setVolume(0);
    } else if (volume === 0) {
      setVolume(50);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            className="glass-card p-8 rounded-2xl bg-[#ffffff08] backdrop-blur-xl border border-[#ffffff10] max-w-md w-full"
          >
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-3xl font-bold text-white">{t('volumeSettings')}</h2>
              <button
                onClick={onClose}
                className="text-[#4ff4f980] hover:text-[#4ff4f9] transition-colors"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="space-y-8">
              <div className="flex items-center gap-4">
                <button
                  onClick={toggleMute}
                  className="text-[#4ff4f9] hover:text-[#4ff4f9] transition-colors"
                >
                  {isMuted ? (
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
                    value={volume}
                    onChange={handleVolumeChange}
                    className="w-full h-2 rounded-lg appearance-none cursor-pointer
                      bg-[#4ff4f940] 
                      [&::-webkit-slider-thumb]:appearance-none
                      [&::-webkit-slider-thumb]:w-4
                      [&::-webkit-slider-thumb]:h-4
                      [&::-webkit-slider-thumb]:rounded-full
                      [&::-webkit-slider-thumb]:bg-[#4ff4f9]
                      [&::-webkit-slider-thumb]:cursor-pointer
                      [&::-webkit-slider-thumb]:transition-all
                      [&::-webkit-slider-thumb]:duration-150
                      [&::-webkit-slider-thumb]:hover:shadow-[0_0_10px_rgba(79,244,249,0.7)]"
                  />
                </div>

                <span className="text-[#4ff4f9] min-w-[3ch] text-right">{volume}%</span>
              </div>

              <div className="text-[#4ff4f980] text-sm space-y-2">
                <p>{t('volumeDescription')}</p>
                <p>{t('muteDescription')}</p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="w-full mt-8 py-4 px-8 rounded-xl font-bold text-lg transition-all duration-300
                bg-gradient-to-r from-[#4ff4f9] to-[#9c6fff] hover:shadow-[0_0_20px_rgba(79,244,249,0.4)]
                text-black hover:scale-[1.02]"
            >
              {t('saveSettings')}
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
} 