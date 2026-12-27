import { useLanguage } from '../../context/LanguageContext';
import { POWER_UP_TYPES } from '../../types/game';
import {
  POWER_UP_COLORS,
  POWER_UP_DESC_KEYS,
  POWER_UP_ICONS,
  POWER_UP_KEYS,
  POWER_UP_LABEL_KEYS,
} from '../game/PowerUpBar';
import { Button, Modal } from '../ui';

interface Props {
  isOpen?: boolean;
  onClose: () => void;
}

/** Vitrine dos power-ups na tela inicial: o que cada um faz, antes de jogar. */
export default function PowerUpsModal({ isOpen = true, onClose }: Props) {
  const { t } = useLanguage();

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      title={t('powerUpsTitle')}
      closeLabel={t('commonClose')}
      size="lg"
      footer={
        <Button variant="primary" size="lg" block onClick={onClose}>
          {t('gotIt')}
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {POWER_UP_TYPES.map((type) => (
            <li
              key={type}
              className="flex items-center gap-3 rounded-2xl border-[3px] border-ink bg-white p-3 shadow-pop-sm"
            >
              <span
                aria-hidden="true"
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-[3px] border-ink text-2xl leading-none ${POWER_UP_COLORS[type]}`}
              >
                {POWER_UP_ICONS[type]}
              </span>
              <div className="min-w-0">
                <p className="font-display text-base font-bold leading-tight">
                  {t(POWER_UP_LABEL_KEYS[type])}{' '}
                  <kbd className="ml-1 rounded-md border-2 border-ink bg-grape-50 px-1 text-xs font-bold leading-4 max-sm:hidden">
                    {POWER_UP_KEYS[type]}
                  </kbd>
                </p>
                <p className="text-sm leading-snug">{t(POWER_UP_DESC_KEYS[type])}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="text-sm sm:text-base">{t('powerUpsRule')}</p>
      </div>
    </Modal>
  );
}
