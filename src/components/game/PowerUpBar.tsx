import { POWER_UP_TYPES, PowerUpType } from '../../types/game';
import { useLanguage } from '../../context/LanguageContext';
import type { TranslationKey } from '../../i18n/translations';

export const POWER_UP_KEYS: Record<PowerUpType, string> = {
  fifty: 'Q',
  skip: 'W',
  time: 'E',
  double: 'R',
};

const ICONS: Record<PowerUpType, string> = {
  fifty: '🎯',
  skip: '⏭️',
  time: '⏱️',
  double: '✨',
};

const LABEL_KEYS: Record<PowerUpType, TranslationKey> = {
  fifty: 'puFifty',
  skip: 'puSkip',
  time: 'puTime',
  double: 'puDouble',
};

const DESC_KEYS: Record<PowerUpType, TranslationKey> = {
  fifty: 'puFiftyDesc',
  skip: 'puSkipDesc',
  time: 'puTimeDesc',
  double: 'puDoubleDesc',
};

interface Props {
  counts: Record<PowerUpType, number>;
  /** Quais podem ser usados agora (considera fase, regras do modo etc.). */
  available: Record<PowerUpType, boolean>;
  doubleActive: boolean;
  onUse: (type: PowerUpType) => void;
}

export default function PowerUpBar({ counts, available, doubleActive, onUse }: Props) {
  const { t } = useLanguage();

  return (
    <div className="flex items-center justify-center gap-[clamp(0.3rem,1vw,0.6rem)] pt-1" role="toolbar" aria-label={t('powerUps')}>
      {POWER_UP_TYPES.map((type) => {
        const count = counts[type];
        const usable = available[type] && count > 0;
        const active = type === 'double' && doubleActive;

        return (
          <button
            key={type}
            type="button"
            disabled={!usable}
            onClick={() => onUse(type)}
            title={`${t(DESC_KEYS[type])} (${POWER_UP_KEYS[type]})`}
            aria-label={`${t(LABEL_KEYS[type])}: ${count}`}
            className={`relative flex items-center gap-1.5 px-[clamp(0.5rem,1.2vw,0.8rem)] h-[clamp(2rem,5vh,2.6rem)] rounded-xl border text-xs font-medium transition-all active:scale-90
              ${
                active
                  ? 'bg-[#ffd16630] border-[#ffd166] text-[#ffd166] shadow-[0_0_14px_rgba(255,209,102,0.4)]'
                  : usable
                    ? 'bg-[#ffffff0a] border-[#ffffff25] text-white hover:bg-[#4ff4f920] hover:border-[#4ff4f9]'
                    : 'bg-[#ffffff04] border-[#ffffff10] text-[#ffffff40] cursor-not-allowed'
              }`}
          >
            <span aria-hidden="true">{ICONS[type]}</span>
            <span className="hidden md:inline">{t(LABEL_KEYS[type])}</span>
            <kbd className="text-[10px] px-1 rounded bg-[#ffffff15]">{POWER_UP_KEYS[type]}</kbd>
            <span
              className={`absolute -top-2 -right-2 min-w-[1.25rem] h-5 px-1 rounded-full text-xs font-bold flex items-center justify-center ${
                count > 0 ? 'bg-[#4ff4f9] text-[#0f1729]' : 'bg-[#ffffff20] text-[#ffffff60]'
              }`}
            >
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
