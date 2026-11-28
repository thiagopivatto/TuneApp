import { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import type { HistoryEntry } from '../../types/history';
import { EmptyState, Chip, ScreenHeader, StatTile } from '../ui';
import FilterChip from './FilterChip';
import { KIND_LABEL_KEY, formatNumber, formatPlayedAt, formatSeconds } from './format';
import ResultChips from './ResultChips';
import RoundRow from './RoundRow';
import SourceThumb from './SourceThumb';

interface Props {
  entry: HistoryEntry;
  onBack: () => void;
}

/** Detalhe de uma partida: resumo, numeros e a lista das musicas na ordem em que tocaram. */
export default function MatchDetail({ entry, onBack }: Props) {
  const { t, language } = useLanguage();
  const [onlyMistakes, setOnlyMistakes] = useState(false);

  const rounds = onlyMistakes ? entry.rounds.filter((round) => !round.correct) : entry.rounds;
  const dash = '-';

  return (
    <div className="h-full flex flex-col">
      <div className="shrink-0 w-full max-w-[64rem] mx-auto">
        <ScreenHeader title={entry.sourceName} onBack={onBack} backLabel={t('back')} />
      </div>

      <div className="scroll-y flex-1 min-h-0 px-3 sm:px-5 pb-4">
        <div className="w-full max-w-[64rem] mx-auto flex flex-col gap-4">
          <div className="rounded-3xl border-[3px] border-ink bg-paper text-ink shadow-pop p-3 flex items-center gap-3">
            <SourceThumb image={entry.sourceImage} sourceType={entry.sourceType} className="w-16 h-16" />
            <div className="min-w-0 flex-1 flex flex-col gap-1">
              <p className="font-display text-lg font-bold leading-tight truncate">{entry.sourceName}</p>
              <div className="flex flex-wrap items-center gap-1">
                <Chip tone="white">{t(KIND_LABEL_KEY[entry.kind])}</Chip>
                <Chip tone="grape">{t(`mode_${entry.mode}`)}</Chip>
                <Chip tone="blue">{t(`diff_${entry.difficulty}`)}</Chip>
                <ResultChips entry={entry} />
              </div>
              <p className="text-xs font-semibold opacity-70">
                {formatPlayedAt(entry.playedAt, language, t)}
              </p>
              {entry.opponents.length > 0 && (
                <p className="text-xs font-semibold opacity-70 truncate">
                  {t('histVs', { names: entry.opponents.join(', ') })}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <StatTile tone="yellow" icon="⭐" label={t('histStatPoints')} value={formatNumber(entry.score, language)} />
            <StatTile
              tone="green"
              icon="✅"
              label={t('histStatCorrect')}
              value={`${entry.correct}/${entry.total}`}
            />
            <StatTile tone="blue" icon="🎯" label={t('accuracy')} value={`${Math.round(entry.accuracy)}%`} />
            <StatTile
              icon="⏱️"
              label={t('histStatAvgTime')}
              value={entry.avgMs === null ? dash : formatSeconds(entry.avgMs)}
            />
            <StatTile
              icon="⚡"
              label={t('histStatFastest')}
              value={entry.fastestMs === null ? dash : formatSeconds(entry.fastestMs)}
            />
            <StatTile tone="pink" icon="🔥" label={t('bestCombo')} value={entry.bestCombo} />
          </div>

          <section aria-labelledby="hist-songs-title" className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 id="hist-songs-title" className="font-display text-xl font-bold text-white text-outline">
                {t('histSongsTitle')}
              </h2>
              <FilterChip active={onlyMistakes} onClick={() => setOnlyMistakes((v) => !v)}>
                {t('histOnlyMistakes')}
              </FilterChip>
            </div>

            {rounds.length === 0 ? (
              <div className="rounded-3xl border-[3px] border-ink bg-paper shadow-pop">
                <EmptyState icon="🎉" title={t('histNoMistakesTitle')} hint={t('histNoMistakesHint')} />
              </div>
            ) : (
              <ol className="flex flex-col gap-3">
                {rounds.map((round) => (
                  <RoundRow key={`${round.index}-${round.trackId}`} round={round} />
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
