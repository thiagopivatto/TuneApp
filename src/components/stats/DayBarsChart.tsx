import { useLanguage } from '../../context/LanguageContext';
import type { DayStat } from '../../types/history';
import { barHeightPercent, weekdayLabel } from './chartMath';

/** Grafico de barras com as partidas dos ultimos dias (o ultimo e hoje). */
export default function DayBarsChart({ days }: { days: DayStat[] }) {
  const { t, language } = useLanguage();
  const max = Math.max(0, ...days.map((day) => day.games));
  const labels = days.map((day) => weekdayLabel(day.date, language));
  const summary = days.map((day, i) => `${labels[i]} ${day.games}`).join(', ');

  return (
    <div role="img" aria-label={t('statLast7Aria', { summary })} className="flex items-end gap-2 h-36">
      {days.map((day, i) => {
        const isToday = i === days.length - 1;
        return (
          <div key={day.date} aria-hidden="true" className="flex-1 min-w-0 h-full flex flex-col items-center justify-end gap-1">
            <span className="text-xs font-bold tabular-nums">{day.games}</span>
            <div className="w-full flex-1 min-h-0 flex items-end">
              <div
                data-testid="day-bar"
                className={`w-full rounded-t-xl border-[3px] border-ink ${isToday ? 'bg-candy-yellow' : 'bg-candy-blue'}`}
                style={{ height: `${barHeightPercent(day.games, max)}%`, minHeight: 4 }}
              />
            </div>
            <span className={`text-xs ${isToday ? 'font-extrabold' : 'font-semibold opacity-70'}`}>{labels[i]}</span>
          </div>
        );
      })}
    </div>
  );
}
