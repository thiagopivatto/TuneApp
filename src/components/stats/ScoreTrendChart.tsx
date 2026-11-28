import { useLanguage } from '../../context/LanguageContext';
import { formatNumber } from '../history/format';
import { TREND_H, TREND_PAD, TREND_W, buildTrendPoints, toPolylinePoints } from './chartMath';

/** Grafico de linha da pontuacao das ultimas partidas (da mais antiga para a mais recente). */
export default function ScoreTrendChart({ trend }: { trend: { playedAt: number; score: number }[] }) {
  const { t, language } = useLanguage();
  const scores = trend.map((point) => point.score);
  const points = buildTrendPoints(scores);
  const summary = scores.map((score) => formatNumber(score, language)).join(', ');

  return (
    <div>
      <svg
        role="img"
        aria-label={t('statTrendAria', { n: scores.length, summary })}
        viewBox={`0 0 ${TREND_W} ${TREND_H}`}
        className="w-full h-auto max-h-48"
      >
        <line
          x1="0"
          y1={TREND_H - TREND_PAD}
          x2={TREND_W}
          y2={TREND_H - TREND_PAD}
          className="stroke-ink"
          strokeWidth="2"
          opacity="0.25"
        />
        {points.length > 1 && (
          <polyline
            data-testid="trend-line"
            points={toPolylinePoints(points)}
            fill="none"
            className="stroke-grape-500"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {points.map((p, i) => (
          <circle
            key={i}
            data-testid="trend-dot"
            cx={p.x}
            cy={p.y}
            r="5"
            className="fill-candy-yellow stroke-ink"
            strokeWidth="2.5"
          />
        ))}
      </svg>
      <div className="flex justify-between text-xs font-bold opacity-70 tabular-nums">
        <span>{formatNumber(scores[0], language)}</span>
        <span>{formatNumber(scores[scores.length - 1], language)}</span>
      </div>
    </div>
  );
}
