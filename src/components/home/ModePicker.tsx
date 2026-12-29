import { GAME_MODES, GameMode, Multiplayer } from '../../types/game';
import { multiplayerAllowed } from '../../game/rules';
import { useLanguage } from '../../context/LanguageContext';
import type { TranslationKey } from '../../i18n/translations';
import { Button } from '../ui';
import RankEmblem from '../rank/RankEmblem';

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
  value: GameMode | null;
  multiplayer: Multiplayer;
  onChange: (mode: GameMode) => void;
  /** Modos oferecidos (padrao: todos). Na sala privada so classico e artista valem. */
  modes?: GameMode[];
  /** Ocupa a altura da coluna e reparte os botoes, sem cortar o texto. */
  fill?: boolean;
  /** No ranqueado, o mesmo brasão, nome e MMR aparecem em cada modo. */
  rank?: { tier: number; name: string; mmr: number };
  /** Colunas da grade (4 em tela larga, 2 por padrão). */
  columns?: 2 | 3 | 4;
  /** Pílulas enxutas (ícone + nome) com o mesmo tamanho dos tipos de música; a descrição vai no título. */
  compact?: boolean;
  /** Lista vertical (ícone, nome e descrição) para a coluna lateral da tela inicial larga. */
  list?: boolean;
}

const GRID_COLUMNS = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4' } as const;

/** Grade de modos de jogo; modos indisponiveis no multijogador ficam desabilitados. */
export default function ModePicker({
  value,
  multiplayer,
  onChange,
  modes = GAME_MODES,
  fill = false,
  rank,
  columns = 2,
  compact = false,
  list = false,
}: Props) {
  const { t } = useLanguage();
  const rows = Math.ceil(modes.length / columns);

  if (list) {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-1.5" role="group" aria-label={t('stepMode')}>
        {modes.map((mode) => {
          const info = MODE_INFO[mode];
          const allowed = multiplayerAllowed(mode, multiplayer);
          const active = value === mode;
          return (
            <button
              key={mode}
              type="button"
              disabled={!allowed}
              aria-pressed={active}
              aria-label={t(info.name)}
              title={allowed ? t(info.desc) : t('modeUnavailableMulti')}
              onClick={() => onChange(mode)}
              className={`bento-interactive flex min-h-[3rem] flex-1 items-center gap-2.5 rounded-2xl border-[3px] border-ink px-2.5 py-1.5 text-left text-ink shadow-pop-sm disabled:opacity-50 ${
                active ? 'bg-candy-yellow' : 'bg-white'
              }`}
            >
              <span aria-hidden="true" className="text-xl leading-none">
                {info.icon}
              </span>
              <span className="min-w-0">
                <span className="block font-display text-sm font-bold leading-tight">{t(info.name)}</span>
                <span className="hidden text-[11px] font-semibold leading-tight opacity-70 xl:line-clamp-2 xl:block">
                  {t(info.desc)}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  if (compact) {
    return (
      <div className={`bento-mode-grid grid gap-2 ${GRID_COLUMNS[columns]}`}>
        {modes.map((mode) => {
          const info = MODE_INFO[mode];
          const allowed = multiplayerAllowed(mode, multiplayer);
          const active = value === mode;
          return (
            <button
              key={mode}
              type="button"
              disabled={!allowed}
              aria-pressed={active}
              aria-label={t(info.name)}
              title={allowed ? t(info.desc) : t('modeUnavailableMulti')}
              onClick={() => onChange(mode)}
              className={`bento-interactive flex min-h-[4.75rem] flex-col items-center justify-center gap-1.5 rounded-2xl border px-2 py-2.5 text-center transition-colors disabled:opacity-50 sm:min-h-[5.5rem] ${
                active
                  ? 'border-2 border-ink bg-candy-yellow text-ink shadow-pop-sm'
                  : 'border-white/15 bg-white/10 text-white hover:bg-white/15'
              }`}
            >
              <span aria-hidden="true" className="shrink-0 text-2xl leading-none">
                {info.icon}
              </span>
              <span className="text-balance font-display text-xs font-bold leading-snug sm:text-[0.8rem]">
                {t(info.name)}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className={`grid gap-1.5 ${GRID_COLUMNS[columns]} ${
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
            {rank && (
              <span className="mt-0.5 flex items-center gap-1.5 text-xs font-bold">
                <RankEmblem tier={rank.tier} size="xs" />
                <span className="min-w-0 truncate">{rank.name}</span>
                <span className="shrink-0 tabular-nums">{rank.mmr} MMR</span>
              </span>
            )}
          </Button>
        );
      })}
    </div>
  );
}
