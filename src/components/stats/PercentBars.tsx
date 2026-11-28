import { useLanguage } from '../../context/LanguageContext';
import { clampPercent } from './chartMath';

export interface PercentBarItem {
  key: string;
  label: string;
  /** 0..100 */
  percent: number;
  /** Texto auxiliar (ex.: "12 partidas"). */
  detail: string;
}

/** Barras horizontais de aproveitamento (uma por linha). */
export default function PercentBars({ items }: { items: PercentBarItem[] }) {
  const { t } = useLanguage();

  return (
    <ul className="flex flex-col gap-3">
      {items.map((item) => {
        const pct = clampPercent(item.percent);
        return (
          <li key={item.key}>
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="font-bold truncate">{item.label}</span>
              <span className="shrink-0 text-xs font-semibold">
                <strong className="font-display text-sm">{pct}%</strong>
                <span className="opacity-70"> · {item.detail}</span>
              </span>
            </div>
            <div
              role="img"
              aria-label={t('statBarAria', { name: item.label, n: pct })}
              className="mt-1 h-5 rounded-full border-[3px] border-ink bg-grape-100 overflow-hidden"
            >
              <div
                data-testid="percent-fill"
                className="h-full bg-candy-green"
                style={{ width: `${pct}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
