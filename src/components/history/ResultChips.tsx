import { useLanguage } from '../../context/LanguageContext';
import type { HistoryEntry } from '../../types/history';
import { Chip } from '../ui';
import { mmrDelta, resultInfo, signed } from './format';

/** Selo de resultado (vitoria/derrota/empate), variacao de MMR (ranqueada) e colocacao (online). */
export default function ResultChips({ entry }: { entry: HistoryEntry }) {
  const { t } = useLanguage();
  const delta = mmrDelta(entry);
  const placement = entry.online?.placement ?? null;
  const info = entry.result ? resultInfo(entry.result) : null;

  if (!info && delta === null && placement === null) return null;

  return (
    <>
      {info && (
        <Chip tone={info.tone}>
          <span aria-hidden="true">{info.icon}</span> {t(info.labelKey)}
        </Chip>
      )}
      {delta !== null && (
        <Chip tone={delta >= 0 ? 'green' : 'pink'}>{t('histMmr', { n: signed(delta) })}</Chip>
      )}
      {placement !== null && <Chip tone="blue">{t('histPlacement', { n: placement })}</Chip>}
    </>
  );
}
