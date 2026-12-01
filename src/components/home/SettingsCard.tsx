import { DIFFICULTIES, Difficulty, SnippetStart } from '../../types/game';
import { getBaseTimeLimit } from '../../game/rules';
import { useLanguage } from '../../context/LanguageContext';
import type { TranslationKey } from '../../i18n/translations';
import { PillRow, ToggleRow } from './SettingsFields';
import {
  CASUAL_PLAYER_OPTIONS,
  CHOICE_OPTIONS,
  MARATHON_SECOND_OPTIONS,
  QUESTION_OPTIONS,
  SNIPPET_STARTS,
  StoredPrefs,
} from './prefs';

const DIFFICULTY_LABELS: Record<Difficulty, TranslationKey> = {
  easy: 'diff_easy',
  medium: 'diff_medium',
  hard: 'diff_hard',
};

const DIFFICULTY_DESCS: Record<Difficulty, TranslationKey> = {
  easy: 'diff_easy_desc',
  medium: 'diff_medium_desc',
  hard: 'diff_hard_desc',
};

const START_LABELS: Record<SnippetStart, TranslationKey> = {
  chorus: 'startChorus',
  start: 'startBeginning',
  random: 'startRandom',
};

interface Props {
  prefs: StoredPrefs;
  onChange: (patch: Partial<StoredPrefs>) => void;
  room: boolean;
  lobbyEdit: boolean;
  /** Tela larga (>= 1024px) ou celular. */
  wide: boolean;
  /** Frase com modo, tipo e dificuldade; sem ela a linha de resumo some. */
  summary?: string;
  hasSource?: boolean;
  onDetails?: () => void;
  /** Só na tela larga: barra que recolhe e expande os ajustes. */
  collapsible?: boolean;
  open?: boolean;
  onToggle?: () => void;
  /** Ajustes numa coluna só (rótulo em cima, pílulas embaixo), para painéis estreitos. */
  stacked?: boolean;
  /** Sem moldura própria, para quando o painel em volta já é um cartão. */
  bare?: boolean;
  className?: string;
}

/** Cartão de ajustes da partida: passo 3 no celular e painel de ajustes no computador. */
export default function SettingsCard({
  prefs,
  onChange,
  room,
  lobbyEdit,
  wide,
  summary,
  hasSource = false,
  onDetails,
  collapsible = false,
  open = true,
  onToggle,
  stacked = false,
  bare = false,
  className = '',
}: Props) {
  const { t } = useLanguage();
  const marathon = prefs.mode === 'marathon';
  const seconds = Math.round(getBaseTimeLimit(prefs.mode, prefs.difficulty) / 1000);
  const isOpen = collapsible ? open : true;

  const chrome = bare
    ? 'gap-2'
    : `rounded-3xl border-[3px] border-ink bg-white shadow-pop-sm ${
        wide ? 'max-h-[50vh] justify-center gap-2 overflow-y-auto p-3' : 'gap-1.5 p-2.5'
      }`;

  return (
    <div className={`flex min-h-0 flex-col text-ink ${chrome} ${className}`}>
      {(summary !== undefined || collapsible) && (
        <div className="flex items-center gap-2">
          {summary !== undefined ? <p className="min-w-0 flex-1 truncate text-sm font-bold">{summary}</p> : <span className="flex-1" />}
          {summary !== undefined && hasSource && (
            <button
              type="button"
              aria-label={t('sourceDetails')}
              onClick={onDetails}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-white text-[10px] font-bold text-ink"
            >
              i
            </button>
          )}
          {collapsible && (
            <button
              type="button"
              aria-expanded={isOpen}
              aria-label={isOpen ? t('settingsCollapse') : t('settingsExpand')}
              title={isOpen ? t('settingsCollapse') : t('settingsExpand')}
              onClick={onToggle}
              className="flex h-7 shrink-0 items-center gap-1 rounded-full border-2 border-ink bg-white px-2.5 text-sm font-bold text-ink hover:bg-ink hover:text-white"
            >
              <span aria-hidden="true">{'\u2699\uFE0E'}</span>
              <span aria-hidden="true">{isOpen ? '▾' : '▴'}</span>
            </button>
          )}
        </div>
      )}
      {isOpen && (
        <>
          <div className={`grid gap-1.5 sm:gap-2 ${wide && !stacked ? 'lg:grid-cols-2 lg:gap-x-8' : ''} ${stacked ? 'gap-y-2.5 sm:gap-y-2.5' : ''}`}>
            <PillRow
              label={t('difficulty')}
              value={prefs.difficulty}
              onPick={(difficulty) => onChange({ difficulty })}
              options={DIFFICULTIES.map((value) => ({ value, name: t(DIFFICULTY_LABELS[value]) }))}
              stacked={stacked}
            />
            {marathon ? (
              <PillRow
                label={t('marathonTime')}
                value={prefs.marathonSeconds}
                onPick={(marathonSeconds) => onChange({ marathonSeconds })}
                options={MARATHON_SECOND_OPTIONS.map((value) => ({ value, name: `${value}s` }))}
                stacked={stacked}
              />
            ) : prefs.mode !== 'survival' ? (
              <PillRow
                label={t('questionsCount')}
                value={prefs.questionsCount}
                onPick={(questionsCount) => onChange({ questionsCount })}
                options={QUESTION_OPTIONS.map((value) => ({ value, name: String(value) }))}
                stacked={stacked}
              />
            ) : null}
            {room && !lobbyEdit && (
              <PillRow
                label={t('casualPlayers')}
                value={prefs.casualMaxPlayers}
                onPick={(casualMaxPlayers) => onChange({ casualMaxPlayers })}
                options={CASUAL_PLAYER_OPTIONS.map((count) => ({
                  value: count as number,
                  name: String(count),
                  ariaName: t('casualPlayerOption', { n: count }),
                }))}
                stacked={stacked}
              />
            )}
            <PillRow
              label={t('settingChoices')}
              value={prefs.choices}
              onPick={(choices) => onChange({ choices })}
              options={CHOICE_OPTIONS.map((value) => ({ value: value as 3 | 4 | 5, name: String(value) }))}
              stacked={stacked}
            />
            {/* Ordem: Power-ups, Trecho da música, Capa. Power-ups só no solo (a sala online não tem barra deles). */}
            {!room && (
              <ToggleRow
                label={t('powerUps')}
                checked={prefs.powerUps}
                onChange={(powerUps) => onChange({ powerUps })}
                stacked={stacked}
              />
            )}
            <PillRow
              label={t('settingSnippetStart')}
              value={prefs.snippetStart}
              onPick={(snippetStart) => onChange({ snippetStart })}
              options={SNIPPET_STARTS.map((value) => ({ value, name: t(START_LABELS[value]) }))}
              stacked={stacked}
            />
            <ToggleRow
              label={t('settingCover')}
              checked={!prefs.hideCover}
              onChange={(show) => onChange({ hideCover: !show })}
              stacked={stacked}
            />
          </div>
          <p className={`text-xs font-semibold leading-snug opacity-70 ${stacked ? 'hidden xl:block' : ''}`}>
            {marathon
              ? t('marathonClock', { n: prefs.marathonSeconds })
              : `${t(DIFFICULTY_DESCS[prefs.difficulty])} · ${t('timePerRound', { n: seconds })}`}
          </p>
        </>
      )}
    </div>
  );
}
