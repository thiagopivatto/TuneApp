import { useLanguage } from '../../context/LanguageContext';
import type { HistoryEntry } from '../../types/history';
import { Chip } from '../ui';
import { formatNumber, formatPlayedAt } from './format';
import ResultChips from './ResultChips';
import SourceThumb from './SourceThumb';

interface Props {
  entry: HistoryEntry;
  onOpen: () => void;
}

/** Cartao (botao) de uma partida na lista do historico. */
export default function HistoryCard({ entry, onOpen }: Props) {
  const { t, language } = useLanguage();

  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full text-left rounded-3xl border-[3px] border-ink bg-paper text-ink shadow-pop p-3 flex items-center gap-3 active:translate-y-[3px] active:shadow-none"
    >
      <SourceThumb image={entry.sourceImage} sourceType={entry.sourceType} />

      <span className="min-w-0 flex-1 flex flex-col gap-1">
        <span className="font-display text-lg font-bold leading-tight truncate">{entry.sourceName}</span>
        <span className="flex flex-wrap items-center gap-1">
          <Chip tone="grape">{t(`mode_${entry.mode}`)}</Chip>
          <Chip tone="blue">{t(`diff_${entry.difficulty}`)}</Chip>
          <ResultChips entry={entry} />
        </span>
        <span className="text-xs font-semibold opacity-70">
          {formatPlayedAt(entry.playedAt, language, t)}
        </span>
        {entry.opponents.length > 0 && (
          <span className="text-xs font-semibold opacity-70 truncate">
            {t('histVs', { names: entry.opponents.join(', ') })}
          </span>
        )}
      </span>

      <span className="shrink-0 text-right flex flex-col items-end">
        <span className="font-display text-2xl font-bold leading-none tabular-nums">
          {formatNumber(entry.score, language)}
        </span>
        <span className="text-xs font-bold opacity-70">{t('score')}</span>
        <span className="text-xs font-bold mt-1">{t('histCorrectOf', { n: entry.correct, total: entry.total })}</span>
        <span className="text-xs font-semibold opacity-70">{Math.round(entry.accuracy)}%</span>
      </span>
    </button>
  );
}
