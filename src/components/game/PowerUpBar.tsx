import { POWER_UP_TYPES, PowerUpType } from '../../types/game';
import { useLanguage } from '../../context/LanguageContext';
import type { TranslationKey } from '../../i18n/translations';

export const POWER_UP_KEYS: Record<PowerUpType, string> = {
  fifty: 'Q',
  skip: 'W',
  time: 'E',
  double: 'R',
};

export const POWER_UP_ICONS: Record<PowerUpType, string> = {
  fifty: '🎯',
  skip: '⏭️',
  time: '⏱️',
  double: '✨',
};

export const POWER_UP_COLORS: Record<PowerUpType, string> = {
  fifty: 'bg-candy-blue',
  skip: 'bg-candy-orange',
  time: 'bg-candy-green',
  double: 'bg-candy-pink',
};

export const POWER_UP_LABEL_KEYS: Record<PowerUpType, TranslationKey> = {
  fifty: 'puFifty',
  skip: 'puSkip',
  time: 'puTime',
  double: 'puDouble',
};

export const POWER_UP_DESC_KEYS: Record<PowerUpType, TranslationKey> = {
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

/** Botoes redondos pequenos: icone, contador (canto superior) e dica de tecla (canto inferior). */
export default function PowerUpBar({ counts, available, doubleActive, onUse }: Props) {
  const { t } = useLanguage();

  return (
    <div className="flex items-center justify-center gap-3 py-1" role="toolbar" aria-label={t('powerUps')}>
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
            title={`${t(POWER_UP_DESC_KEYS[type])} (${POWER_UP_KEYS[type]})`}
            aria-label={`${t(POWER_UP_LABEL_KEYS[type])}: ${count}`}
            aria-pressed={active}
            className={`relative w-[44px] h-[44px] shrink-0 rounded-full border-[3px] border-ink text-xl leading-none transition-all
              focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70 ${
                usable
                  ? `${POWER_UP_COLORS[type]} shadow-pop-sm active:translate-y-[3px] active:shadow-none hover:brightness-105`
                  : 'bg-white/60 opacity-50 cursor-not-allowed'
              } ${active ? 'ring-4 ring-candy-yellow' : ''}`}
          >
            <span aria-hidden="true">{POWER_UP_ICONS[type]}</span>
            <span
              aria-hidden="true"
              className="absolute -top-2 -right-2 min-w-[1.25rem] h-5 px-1 rounded-full border-2 border-ink bg-white text-ink text-xs font-bold leading-none flex items-center justify-center"
            >
              {count}
            </span>
            <kbd
              aria-hidden="true"
              className="absolute -bottom-2 left-1/2 -translate-x-1/2 px-1 rounded-md border-2 border-ink bg-white text-ink text-xs font-bold leading-4 max-sm:hidden"
            >
              {POWER_UP_KEYS[type]}
            </kbd>
          </button>
        );
      })}
    </div>
  );
}
