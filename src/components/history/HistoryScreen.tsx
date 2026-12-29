import { useEffect, useState } from 'react';
import { useLanguage, type TranslationKey } from '../../context/LanguageContext';
import { useGameHistory } from '../../hooks/useGameHistory';
import type { HistoryKind } from '../../types/history';
import LoadingSpinner from '../LoadingSpinner';
import { EmptyState, ScreenHeader } from '../ui';
import FilterChip from './FilterChip';
import HistoryCard from './HistoryCard';
import MatchDetail from './MatchDetail';

interface Props {
  onBack: () => void;
  /** Quando informado e existente no historico, abre direto o detalhe dessa partida. */
  initialEntryId?: string | null;
  /** Dentro das estatísticas: o título fica na tela de cima. */
  embedded?: boolean;
  /** Voltar do detalhe sai da tela em vez de voltar para a lista. */
  closeDetailToParent?: boolean;
  /** Avisa quando o detalhe de uma partida está aberto. */
  onDetailChange?: (open: boolean) => void;
}

type Filter = 'all' | HistoryKind;

const FILTERS: { id: Filter; labelKey: TranslationKey }[] = [
  { id: 'all', labelKey: 'histFilterAll' },
  { id: 'solo', labelKey: 'histFilterSolo' },
  { id: 'local_versus', labelKey: 'histFilterVersus' },
  { id: 'online', labelKey: 'histFilterOnline' },
];

/** Historico de partidas: filtros por tipo, lista de cartoes e detalhe de cada partida. */
export default function HistoryScreen({
  onBack,
  initialEntryId = null,
  embedded = false,
  closeDetailToParent = false,
  onDetailChange,
}: Props) {
  const { t } = useLanguage();
  const { entries, loading } = useGameHistory();
  const [filter, setFilter] = useState<Filter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(initialEntryId);

  useEffect(() => {
    onDetailChange?.(selectedId !== null);
  }, [onDetailChange, selectedId]);

  const selected = entries.find((entry) => entry.id === selectedId);
  if (selected) {
    return (
      <MatchDetail
        entry={selected}
        onBack={() => (closeDetailToParent ? onBack() : setSelectedId(null))}
      />
    );
  }

  const visible = filter === 'all' ? entries : entries.filter((entry) => entry.kind === filter);

  let body;
  if (loading && entries.length === 0) {
    body = (
      <div role="status" className="flex flex-col items-center justify-center gap-2 py-16 text-white">
        <LoadingSpinner size="large" />
        <p className="font-display text-lg font-bold text-outline">{t('histLoading')}</p>
      </div>
    );
  } else if (entries.length === 0) {
    body = (
      <div className="rounded-3xl border-[3px] border-ink bg-paper shadow-pop">
        <EmptyState icon="📜" title={t('histEmptyTitle')} hint={t('histEmptyHint')} />
      </div>
    );
  } else if (visible.length === 0) {
    body = (
      <div className="rounded-3xl border-[3px] border-ink bg-paper shadow-pop">
        <EmptyState icon="🔍" title={t('histFilterEmptyTitle')} hint={t('histFilterEmptyHint')} />
      </div>
    );
  } else {
    body = (
      <ul className="flex flex-col gap-3">
        {visible.map((entry) => (
          <li key={entry.id}>
            <HistoryCard entry={entry} onOpen={() => setSelectedId(entry.id)} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="bento-screen h-full flex flex-col">
      <div className="shrink-0 w-full max-w-[64rem] mx-auto">
        {!embedded && <ScreenHeader title={t('histTitle')} onBack={onBack} backLabel={t('back')} />}
        <div role="group" aria-label={t('histFiltersLabel')} className="px-3 sm:px-5 pb-2 flex flex-wrap gap-2">
          {FILTERS.map(({ id, labelKey }) => (
            <FilterChip key={id} active={filter === id} onClick={() => setFilter(id)}>
              {t(labelKey)}
            </FilterChip>
          ))}
        </div>
      </div>

      <div className="scroll-y flex-1 min-h-0 px-3 sm:px-5 pb-4">
        <div className="w-full max-w-[64rem] mx-auto">{body}</div>
      </div>
    </div>
  );
}
