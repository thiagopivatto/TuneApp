import { useState } from 'react';
import { DIFFICULTIES, Difficulty } from '../../types/game';
import { useLanguage } from '../../context/LanguageContext';
import type { TranslationKey } from '../../i18n/translations';
import { PillRow, ToggleRow } from './SettingsFields';
import PowerUpsModal from './PowerUpsModal';
import {
  CASUAL_PLAYER_OPTIONS,
  CHOICE_OPTIONS,
  MARATHON_SECOND_OPTIONS,
  QUESTION_OPTIONS,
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
  /** Tabelinha alinhada de ajustes (rótulos na linha de cima / controles alinhados abaixo). */
  tabular?: boolean;
  className?: string;
  selection?: { difficulty: boolean; questionsCount: boolean; marathonSeconds?: boolean; choices: boolean };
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
  tabular = false,
  className = '',
  selection,
}: Props) {
  const { t } = useLanguage();
  const [powerUpsInfoOpen, setPowerUpsInfoOpen] = useState(false);
  const marathon = prefs.mode === 'marathon';
  const isOpen = collapsible ? open : true;

  const chrome = bare
    ? 'gap-2'
    : `rounded-3xl border-[3px] border-ink bg-white shadow-pop-sm ${
        wide ? 'max-h-[50vh] justify-center gap-2 overflow-y-auto p-3' : 'gap-1.5 p-2.5'
      }`;

  const renderSegmentedCell = <T extends string | number>(
    label: string,
    options: { value: T; name: string; ariaName?: string }[],
    value: T | null,
    onPick: (value: T) => void
  ) => (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex h-9 w-full min-w-0 items-stretch overflow-hidden rounded-full border-2 border-ink bg-white divide-x divide-ink/20"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={option.ariaName}
            onClick={() => onPick(option.value)}
            className={`flex h-full min-w-0 flex-1 items-center justify-center whitespace-nowrap px-1.5 text-center text-xs font-bold leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-candy-blue ${
              active ? 'bg-candy-yellow text-ink' : 'bg-white text-ink hover:bg-grape-50'
            }`}
          >
            {option.name}
          </button>
        );
      })}
    </div>
  );

  const tabularContent = (
    <table className="bento-settings-table w-full table-fixed border-collapse text-left">
      <thead className={wide ? '' : 'hidden'}>
        <tr className="text-[11px] font-bold uppercase tracking-wide text-white/75">
          <th className="pb-1.5 pr-2 font-bold">{t('difficulty')}</th>
          {marathon ? (
            <th className="pb-1.5 px-2 font-bold">{t('marathonTime')}</th>
          ) : prefs.mode !== 'survival' ? (
            <th className="pb-1.5 px-2 font-bold">{t('questionsCount')}</th>
          ) : null}
          {room && !lobbyEdit && <th className="pb-1.5 px-2 font-bold">{t('casualPlayers')}</th>}
          <th className="pb-1.5 px-2 font-bold">{t('settingChoices')}</th>
          {!room && <th className="w-[8.5rem] pb-1.5 pl-2 font-bold">{t('powerUps')}</th>}
        </tr>
      </thead>
      <tbody>
        {wide ? (
          <tr>
            <td className="align-middle pr-2">
              {renderSegmentedCell(
                t('difficulty'),
                DIFFICULTIES.map((value) => ({ value, name: t(DIFFICULTY_LABELS[value]) })),
                selection && !selection.difficulty ? null : prefs.difficulty,
                (difficulty) => onChange({ difficulty })
              )}
            </td>
            {marathon ? (
              <td className="align-middle px-2">
                {renderSegmentedCell(
                  t('marathonTime'),
                  MARATHON_SECOND_OPTIONS.map((value) => ({ value, name: `${value}s` })),
                  selection && selection.marathonSeconds === false ? null : prefs.marathonSeconds,
                  (marathonSeconds) => onChange({ marathonSeconds })
                )}
              </td>
            ) : prefs.mode !== 'survival' ? (
              <td className="align-middle px-2">
                {renderSegmentedCell(
                  t('questionsCount'),
                  QUESTION_OPTIONS.map((value) => ({ value, name: String(value) })),
                  selection && !selection.questionsCount ? null : prefs.questionsCount,
                  (questionsCount) => onChange({ questionsCount })
                )}
              </td>
            ) : null}
            {room && !lobbyEdit && (
              <td className="align-middle px-2">
                {renderSegmentedCell(
                  t('casualPlayers'),
                  CASUAL_PLAYER_OPTIONS.map((count) => ({
                    value: count as number,
                    name: String(count),
                    ariaName: t('casualPlayerOption', { n: count }),
                  })),
                  prefs.casualMaxPlayers,
                  (casualMaxPlayers) => onChange({ casualMaxPlayers })
                )}
              </td>
            )}
            <td className="align-middle px-2">
              {renderSegmentedCell(
                t('settingChoices'),
                CHOICE_OPTIONS.map((value) => ({ value: value as 3 | 4 | 5, name: String(value) })),
                selection && !selection.choices ? null : prefs.choices,
                (choices) => onChange({ choices })
              )}
            </td>
            {!room && (
              <td className="align-middle pl-2">
                <div className="flex h-9 items-center gap-2">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={prefs.powerUps}
                    aria-label={t('powerUps')}
                    onClick={() => onChange({ powerUps: !prefs.powerUps })}
                    className={`relative h-8 w-14 shrink-0 rounded-full border-2 border-ink transition-colors ${
                      prefs.powerUps ? 'bg-candy-green' : 'bg-grape-200'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute left-0.5 top-1/2 h-5 w-5 -translate-y-1/2 rounded-full border-2 border-ink bg-white shadow-sm transition-transform ${
                        prefs.powerUps ? 'translate-x-6' : 'translate-x-0'
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-label={t('powerUpsTitle')}
                    title={t('powerUpsTitle')}
                    onClick={() => setPowerUpsInfoOpen(true)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-white text-sm font-bold text-ink hover:bg-candy-yellow"
                  >
                    <span aria-hidden="true">i</span>
                  </button>
                </div>
              </td>
            )}
          </tr>
        ) : (
          <>
            <tr className="border-b border-white/10">
              <th scope="row" className="w-[6.5rem] py-1.5 pr-2 text-xs font-bold text-white/85">{t('difficulty')}</th>
              <td className="py-1.5">
                {renderSegmentedCell(
                  t('difficulty'),
                  DIFFICULTIES.map((value) => ({ value, name: t(DIFFICULTY_LABELS[value]) })),
                  selection && !selection.difficulty ? null : prefs.difficulty,
                  (difficulty) => onChange({ difficulty })
                )}
              </td>
            </tr>
            {marathon ? (
              <tr className="border-b border-white/10">
                <th scope="row" className="py-1.5 pr-2 text-xs font-bold text-white/85">{t('marathonTime')}</th>
                <td className="py-1.5">
                  {renderSegmentedCell(
                    t('marathonTime'),
                    MARATHON_SECOND_OPTIONS.map((value) => ({ value, name: `${value}s` })),
                    selection && selection.marathonSeconds === false ? null : prefs.marathonSeconds,
                    (marathonSeconds) => onChange({ marathonSeconds })
                  )}
                </td>
              </tr>
            ) : prefs.mode !== 'survival' ? (
              <tr className="border-b border-white/10">
                <th scope="row" className="py-1.5 pr-2 text-xs font-bold text-white/85">{t('questionsCount')}</th>
                <td className="py-1.5">
                  {renderSegmentedCell(
                    t('questionsCount'),
                    QUESTION_OPTIONS.map((value) => ({ value, name: String(value) })),
                    selection && !selection.questionsCount ? null : prefs.questionsCount,
                    (questionsCount) => onChange({ questionsCount })
                  )}
                </td>
              </tr>
            ) : null}
            <tr className={!room ? 'border-b border-white/10' : ''}>
              <th scope="row" className="py-1.5 pr-2 text-xs font-bold text-white/85">{t('settingChoices')}</th>
              <td className="py-1.5">
                {renderSegmentedCell(
                  t('settingChoices'),
                  CHOICE_OPTIONS.map((value) => ({ value: value as 3 | 4 | 5, name: String(value) })),
                  selection && !selection.choices ? null : prefs.choices,
                  (choices) => onChange({ choices })
                )}
              </td>
            </tr>
            {!room && (
              <tr>
                <th scope="row" className="py-1.5 pr-2 text-xs font-bold text-white/85">{t('powerUps')}</th>
                <td className="py-1.5">
                  <div className="flex h-9 items-center gap-2">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={prefs.powerUps}
                      aria-label={t('powerUps')}
                      onClick={() => onChange({ powerUps: !prefs.powerUps })}
                      className={`relative h-8 w-14 shrink-0 rounded-full border-2 border-ink transition-colors ${
                        prefs.powerUps ? 'bg-candy-green' : 'bg-grape-200'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute left-0.5 top-1/2 h-5 w-5 -translate-y-1/2 rounded-full border-2 border-ink bg-white shadow-sm transition-transform ${
                          prefs.powerUps ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      aria-label={t('powerUpsTitle')}
                      title={t('powerUpsTitle')}
                      onClick={() => setPowerUpsInfoOpen(true)}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-white text-sm font-bold text-ink hover:bg-candy-yellow"
                    >
                      <span aria-hidden="true">i</span>
                    </button>
                  </div>
                </td>
              </tr>
            )}
          </>
        )}
      </tbody>
    </table>
  );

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
      {isOpen && tabular && tabularContent}
      {isOpen && !tabular && (
        <>
          <div className={`grid gap-1.5 sm:gap-2 ${wide && !stacked ? 'lg:grid-cols-4 lg:gap-x-3' : ''} ${stacked ? 'gap-y-2.5 sm:gap-y-2.5' : ''}`}>
            <PillRow
              label={t('difficulty')}
              value={selection && !selection.difficulty ? null : prefs.difficulty}
              onPick={(difficulty) => onChange({ difficulty })}
              options={DIFFICULTIES.map((value) => ({ value, name: t(DIFFICULTY_LABELS[value]) }))}
              stacked={stacked}
            />
            {marathon ? (
              <PillRow
                label={t('marathonTime')}
                value={selection && selection.marathonSeconds === false ? null : prefs.marathonSeconds}
                onPick={(marathonSeconds) => onChange({ marathonSeconds })}
                options={MARATHON_SECOND_OPTIONS.map((value) => ({ value, name: `${value}s` }))}
                stacked={stacked}
              />
            ) : prefs.mode !== 'survival' ? (
              <PillRow
                label={t('questionsCount')}
                value={selection && !selection.questionsCount ? null : prefs.questionsCount}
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
              value={selection && !selection.choices ? null : prefs.choices}
              onPick={(choices) => onChange({ choices })}
              options={CHOICE_OPTIONS.map((value) => ({ value: value as 3 | 4 | 5, name: String(value) }))}
              stacked={stacked}
            />
            {/* Power-ups só no solo: a sala online não tem barra deles. */}
            {!room && (
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <ToggleRow
                    label={t('powerUps')}
                    checked={prefs.powerUps}
                    onChange={(powerUps) => onChange({ powerUps })}
                    stacked={stacked}
                  />
                </div>
                <button type="button" aria-haspopup="dialog" aria-label={t('powerUpsTitle')} title={t('powerUpsTitle')} onClick={() => setPowerUpsInfoOpen(true)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-white text-sm font-bold text-ink hover:bg-candy-yellow">
                  <span aria-hidden="true">i</span>
                </button>
              </div>
            )}
          </div>
          <p className={`text-xs font-semibold leading-snug opacity-70 ${stacked ? 'hidden xl:block' : ''}`}>
            {marathon ? t('marathonClock', { n: prefs.marathonSeconds }) : t(DIFFICULTY_DESCS[prefs.difficulty])}
          </p>
        </>
      )}
      {!room && <PowerUpsModal isOpen={powerUpsInfoOpen} onClose={() => setPowerUpsInfoOpen(false)} />}
    </div>
  );
}
