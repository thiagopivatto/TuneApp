import { useLanguage } from '../context/LanguageContext';
import { TranslationKey } from '../i18n/translations';
import { useTheme } from './store';
import { THEME_LIST } from './themes';

/** Lista de temas do perfil: so o titulo de cada tema; tocar muda o app na hora. */
export default function ThemePicker() {
  const { t } = useLanguage();
  const { themeId, setTheme } = useTheme();

  return (
    <div className="flex flex-col gap-1.5">
      <div className="text-xs font-extrabold uppercase tracking-wide text-ink/70">{t('profTheme')}</div>
      <div
        role="radiogroup"
        aria-label={t('profTheme')}
        className="scroll-y grid max-h-60 grid-cols-2 gap-2 rounded-2xl border-[3px] border-ink p-2 sm:grid-cols-3"
      >
        {THEME_LIST.map((def) => {
          const selected = def.id === themeId;
          return (
            <button
              key={def.id}
              type="button"
              role="radio"
              aria-checked={selected}
              data-theme-option={def.id}
              onClick={() => setTheme(def.id)}
              className={`flex min-h-[2.75rem] min-w-0 items-center rounded-2xl border-[3px] border-ink px-3 py-1.5 text-left text-sm font-bold leading-tight text-ink ${
                selected ? 'bg-candy-yellow shadow-pop-sm' : 'bg-white hover:bg-grape-50'
              }`}
            >
              {t(`theme_${def.id}` as TranslationKey)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
