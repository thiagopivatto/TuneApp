import { GAME_MODES, GameMode, Multiplayer } from '../../types/game';
import { multiplayerAllowed } from '../../game/rules';
import { useLanguage } from '../../context/LanguageContext';
import type { TranslationKey } from '../../i18n/translations';

const MODE_INFO: Record<GameMode, { icon: string; name: TranslationKey; desc: TranslationKey }> = {
  classic: { icon: '🎧', name: 'mode_classic', desc: 'mode_classic_desc' },
  artist: { icon: '🎤', name: 'mode_artist', desc: 'mode_artist_desc' },
  complete: { icon: '⌨️', name: 'mode_complete', desc: 'mode_complete_desc' },
  snippets: { icon: '✂️', name: 'mode_snippets', desc: 'mode_snippets_desc' },
  survival: { icon: '❤️', name: 'mode_survival', desc: 'mode_survival_desc' },
};

interface Props {
  value: GameMode;
  multiplayer: Multiplayer;
  onChange: (mode: GameMode) => void;
}

export default function ModePicker({ value, multiplayer, onChange }: Props) {
  const { t } = useLanguage();

  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        {GAME_MODES.map((mode, index) => {
          const info = MODE_INFO[mode];
          const allowed = multiplayerAllowed(mode, multiplayer);
          const active = value === mode;
          const lastOdd = index === GAME_MODES.length - 1 && GAME_MODES.length % 2 === 1;

          return (
            <button
              key={mode}
              type="button"
              disabled={!allowed}
              aria-pressed={active}
              title={allowed ? t(info.desc) : t('modeUnavailableMulti')}
              onClick={() => onChange(mode)}
              className={`flex items-center gap-2 px-2.5 h-[3.1rem] rounded-xl border text-left transition-all hover:-translate-y-0.5 active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0 ${
                lastOdd ? 'col-span-2' : ''
              } ${
                active
                  ? 'bg-[#9c6fff25] border-[#9c6fff] shadow-[0_0_14px_rgba(156,111,255,0.3)]'
                  : 'bg-[#ffffff08] border-[#ffffff12] hover:bg-[#ffffff12]'
              }`}
            >
              <span className="text-xl" aria-hidden="true">
                {info.icon}
              </span>
              <span className="font-semibold text-white text-sm leading-tight">{t(info.name)}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-[#ffffffb0] leading-snug min-h-[2.2rem]">
        {multiplayerAllowed(value, multiplayer) ? t(MODE_INFO[value].desc) : t('modeUnavailableMulti')}
      </p>
    </div>
  );
}
