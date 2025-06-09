import { motion, AnimatePresence } from 'framer-motion';
import { useLanguage } from '../context/LanguageContext';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export default function RulesModal({ isOpen, onClose }: Props) {
  const { t } = useLanguage();

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            className="glass-card p-8 rounded-2xl bg-[#ffffff08] backdrop-blur-xl border border-[#ffffff10] max-w-2xl w-full"
          >
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-3xl font-bold text-white">{t('howToPlay')}</h2>
              <button
                onClick={onClose}
                className="text-[#4ff4f980] hover:text-[#4ff4f9] transition-colors"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="space-y-6 text-[#4ff4f980]">
              <div>
                <h3 className="text-xl font-semibold text-white mb-2">{t('gameObjective')}</h3>
                <p>{t('gameObjective')}</p>
              </div>

              <div>
                <h3 className="text-xl font-semibold text-white mb-2">{t('howToScore')}</h3>
                <ul className="list-disc list-inside space-y-2">
                  <li>{t('correctAnswer')}</li>
                  <li>{t('timeBonus')}</li>
                  <li>{t('wrongAnswer')}</li>
                </ul>
              </div>

              <div>
                <h3 className="text-xl font-semibold text-white mb-2">{t('gameModes')}</h3>
                <ul className="list-disc list-inside space-y-2">
                  <li><span className="text-white">{t('easy')}:</span> {t('easyDescription')}</li>
                  <li><span className="text-white">{t('medium')}:</span> {t('mediumDescription')}</li>
                  <li><span className="text-white">{t('hard')}:</span> {t('hardDescription')}</li>
                </ul>
              </div>

              <div>
                <h3 className="text-xl font-semibold text-white mb-2">{t('tips')}</h3>
                <ul className="list-disc list-inside space-y-2">
                  <li>{t('tip1')}</li>
                  <li>{t('tip2')}</li>
                  <li>{t('tip3')}</li>
                </ul>
              </div>
            </div>

            <button
              onClick={onClose}
              className="w-full mt-8 py-4 px-8 rounded-xl font-bold text-lg transition-all duration-300
                bg-gradient-to-r from-[#4ff4f9] to-[#9c6fff] hover:shadow-[0_0_20px_rgba(79,244,249,0.4)]
                text-black hover:scale-[1.02]"
            >
              {t('gotIt')}
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
} 