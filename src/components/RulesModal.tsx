import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLanguage } from '../context/LanguageContext';
import { GAME_MODES } from '../types/game';
import type { TranslationKey } from '../i18n/translations';

interface Props {
  isOpen?: boolean;
  onClose: () => void;
}

type Tab = 'basics' | 'modes' | 'extras';

const TABS: { id: Tab; label: TranslationKey }[] = [
  { id: 'basics', label: 'tabBasics' },
  { id: 'modes', label: 'modesTitle' },
  { id: 'extras', label: 'tabExtras' },
];

export default function RulesModal({ isOpen = true, onClose }: Props) {
  const { t } = useLanguage();
  const [tab, setTab] = useState<Tab>('basics');

  useEffect(() => {
    if (!isOpen) return;
    setTab('basics');
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const heading = 'text-base font-semibold text-white mb-1';
  const list = 'list-disc list-inside space-y-1';

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 z-50"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={t('howToPlay')}
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="flex flex-col gap-2 p-[clamp(0.75rem,2vh,1.5rem)] rounded-2xl bg-[#0f1729]/95 backdrop-blur-xl border border-[#ffffff15] w-full max-w-[40rem] h-[min(92dvh,44rem)]"
          >
            <div className="shrink-0 flex justify-between items-center">
              <h2 className="text-2xl font-bold text-white">{t('howToPlay')}</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label={t('cancel')}
                className="text-[#4ff4f980] hover:text-[#4ff4f9] transition-colors"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="shrink-0 grid grid-cols-3 gap-1.5" role="tablist">
              {TABS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  onClick={() => setTab(item.id)}
                  className={`h-[2.2rem] rounded-lg text-sm font-semibold border transition-colors ${
                    tab === item.id
                      ? 'bg-[#4ff4f920] border-[#4ff4f9] text-[#4ff4f9]'
                      : 'bg-[#ffffff08] border-[#ffffff15] text-[#ffffffb0] hover:bg-[#ffffff12]'
                  }`}
                >
                  {t(item.label)}
                </button>
              ))}
            </div>

            <div className="flex-1 min-h-0 overflow-hidden text-sm text-[#cbd5e1]" role="tabpanel">
              {tab === 'basics' && (
                <div className="space-y-3">
                  <div>
                    <h3 className={heading}>{t('objectiveTitle')}</h3>
                    <p>{t('gameObjective')}</p>
                  </div>
                  <div>
                    <h3 className={heading}>{t('howToScore')}</h3>
                    <ul className={list}>
                      <li>{t('ruleSpeed')}</li>
                      <li>{t('ruleCombo')}</li>
                      <li>{t('ruleDifficulty')}</li>
                    </ul>
                  </div>
                  <div>
                    <h3 className={heading}>{t('tips')}</h3>
                    <ul className={list}>
                      <li>{t('tip1')}</li>
                      <li>{t('tip2')}</li>
                      <li>{t('tip3')}</li>
                    </ul>
                  </div>
                </div>
              )}

              {tab === 'modes' && (
                <ul className="space-y-2">
                  {GAME_MODES.map((mode) => (
                    <li key={mode}>
                      <b className="text-white">{t(`mode_${mode}` as TranslationKey)}:</b>{' '}
                      {t(`mode_${mode}_desc` as TranslationKey)}
                    </li>
                  ))}
                </ul>
              )}

              {tab === 'extras' && (
                <div className="space-y-3">
                  <div>
                    <h3 className={heading}>{t('powerUpsTitle')}</h3>
                    <ul className={list}>
                      <li>
                        <b className="text-white">{t('puFifty')}</b> (Q): {t('puFiftyDesc')}
                      </li>
                      <li>
                        <b className="text-white">{t('puSkip')}</b> (W): {t('puSkipDesc')}
                      </li>
                      <li>
                        <b className="text-white">{t('puTime')}</b> (E): {t('puTimeDesc')}
                      </li>
                      <li>
                        <b className="text-white">{t('puDouble')}</b> (R): {t('puDoubleDesc')}
                      </li>
                    </ul>
                    <p className="mt-1 text-xs">{t('powerUpsRule')}</p>
                  </div>
                  <div>
                    <h3 className={heading}>{t('multiTitle')}</h3>
                    <ul className={list}>
                      <li>
                        <b className="text-white">{t('multi_duel')}:</b> {t('multi_duel_desc')} ({t('duelHint')})
                      </li>
                      <li>
                        <b className="text-white">{t('multi_turns')}:</b> {t('multi_turns_desc')}
                      </li>
                    </ul>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="shrink-0 h-[2.8rem] px-8 rounded-xl font-bold transition-all duration-300
                bg-gradient-to-r from-[#4ff4f9] to-[#4facff] hover:shadow-[0_0_20px_rgba(79,244,249,0.4)]
                text-[#0f1729] hover:scale-[1.01] active:scale-95"
            >
              {t('gotIt')}
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
