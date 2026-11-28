import { useEffect, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { GAME_MODES } from '../types/game';
import { Button, Modal } from './ui';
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

const HEADING = 'font-display text-lg font-bold mb-1';
const LIST = 'list-disc list-inside space-y-1';

export default function RulesModal({ isOpen = true, onClose }: Props) {
  const { t } = useLanguage();
  const [tab, setTab] = useState<Tab>('basics');

  useEffect(() => {
    if (isOpen) setTab('basics');
  }, [isOpen]);

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      title={t('howToPlay')}
      closeLabel={t('commonClose')}
      size="lg"
      footer={
        <Button variant="primary" size="lg" block onClick={onClose}>
          {t('gotIt')}
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-3 gap-2" role="tablist">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`min-h-[2.75rem] rounded-2xl border-[3px] border-ink px-1 font-display text-sm font-semibold leading-tight transition-colors ${
                tab === item.id ? 'bg-candy-blue shadow-pop-sm' : 'bg-white hover:bg-grape-50'
              }`}
            >
              {t(item.label)}
            </button>
          ))}
        </div>

        <div className="text-sm sm:text-base" role="tabpanel">
          {tab === 'basics' && (
            <div className="space-y-4">
              <div>
                <h3 className={HEADING}>{t('objectiveTitle')}</h3>
                <p>{t('gameObjective')}</p>
              </div>
              <div>
                <h3 className={HEADING}>{t('howToScore')}</h3>
                <ul className={LIST}>
                  <li>{t('ruleSpeed')}</li>
                  <li>{t('ruleCombo')}</li>
                  <li>{t('ruleDifficulty')}</li>
                </ul>
              </div>
              <div>
                <h3 className={HEADING}>{t('tips')}</h3>
                <ul className={LIST}>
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
                  <b>{t(`mode_${mode}` as TranslationKey)}:</b> {t(`mode_${mode}_desc` as TranslationKey)}
                </li>
              ))}
            </ul>
          )}

          {tab === 'extras' && (
            <div className="space-y-4">
              <div>
                <h3 className={HEADING}>{t('powerUpsTitle')}</h3>
                <ul className={LIST}>
                  <li>
                    <b>{t('puFifty')}</b> (Q): {t('puFiftyDesc')}
                  </li>
                  <li>
                    <b>{t('puSkip')}</b> (W): {t('puSkipDesc')}
                  </li>
                  <li>
                    <b>{t('puTime')}</b> (E): {t('puTimeDesc')}
                  </li>
                  <li>
                    <b>{t('puDouble')}</b> (R): {t('puDoubleDesc')}
                  </li>
                </ul>
                <p className="mt-1 text-xs font-semibold opacity-70">{t('powerUpsRule')}</p>
              </div>
              <div>
                <h3 className={HEADING}>{t('multiTitle')}</h3>
                <ul className={LIST}>
                  <li>
                    <b>{t('multi_duel')}:</b> {t('multi_duel_desc')} ({t('duelHint')})
                  </li>
                  <li>
                    <b>{t('multi_turns')}:</b> {t('multi_turns_desc')}
                  </li>
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
