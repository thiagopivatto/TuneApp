import { GAME_MODES, GameMode, Multiplayer } from '../../types/game';
import { multiplayerAllowed } from '../../game/rules';
import { useLanguage } from '../../context/LanguageContext';
import type { TranslationKey } from '../../i18n/translations';
import { Button } from '../ui';

const MODE_INFO: Record<GameMode, { icon: string; name: TranslationKey; desc: TranslationKey }> = {
  classic: { icon: '🎧', name: 'mode_classic', desc: 'mode_classic_desc' },
  artist: { icon: '🎤', name: 'mode_artist', desc: 'mode_artist_desc' },
  complete: { icon: '⌨️', name: 'mode_complete', desc: 'mode_complete_desc' },
  snippets: { icon: '✂️', name: 'mode_snippets', desc: 'mode_snippets_desc' },
  survival: { icon: '❤️', name: 'mode_survival', desc: 'mode_survival_desc' },
  year: { icon: '📅', name: 'mode_year', desc: 'mode_year_desc' },
  marathon: { icon: '♾️', name: 'mode_marathon', desc: 'mode_marathon_desc' },
};

interface Props {
  value: GameMode;
  multiplayer: Multiplayer;
  onChange: (mode: GameMode) => void;
  /** Modos oferecidos (padrao: todos). Na sala privada so classico e artista valem. */
  modes?: GameMode[];
  /** Ocupa a altura da coluna e reparte os botoes, sem cortar o texto. */
  fill?: boolean;
}

/** Grade de modos de jogo; modos indisponiveis no multijogador ficam desabilitados. */
export default function ModePicker({ value, multiplayer, onChange, modes = GAME_MODES, fill = false }: Props) {
  const { t } = useLanguage();
  const rows = Math.ceil(modes.length / 2);

  return (
    <div
      className={`grid grid-cols-2 gap-1.5 ${
        fill ? 'xl:[@media(min-height:640px)]:h-full xl:[@media(min-height:640px)]:min-h-0 xl:[@media(min-height:640px)]:flex-1' : ''
      }`}
      style={fill ? { gridTemplateRows: `repeat(${rows}, minmax(min-content, 1fr))` } : undefined}
    >
      {modes.map((mode) => {
        const info = MODE_INFO[mode];
        const allowed = multiplayerAllowed(mode, multiplayer);
        const hint = allowed ? t(info.desc) : t('modeUnavailableMulti');
        return (
          <Button
            key={mode}
            variant={value === mode ? 'primary' : 'light'}
            size="md"
            block
            disabled={!allowed}
            aria-pressed={value === mode}
            aria-label={t(info.name)}
            title={hint}
            onClick={() => onChange(mode)}
            className={`!h-auto !flex-col !items-stretch !justify-center !gap-0.5 !px-2 !py-1.5 text-left min-h-[4.25rem] ${
              fill ? 'xl:[@media(min-height:640px)]:h-full' : ''
            }`}
          >
            <span className="flex items-center gap-1 text-[clamp(0.75rem,1.6vh,0.95rem)] leading-tight">
              <span aria-hidden="true" className="shrink-0 text-base leading-none">
                {info.icon}
              </span>
              <span className="min-w-0 text-balance">{t(info.name)}</span>
            </span>
            <span className="text-balance text-[clamp(0.7rem,1.5vh,0.85rem)] font-semibold leading-snug opacity-80">
              {hint}
            </span>
          </Button>
        );
      })}
    </div>
  );
}
