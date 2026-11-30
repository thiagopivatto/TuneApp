import { ReactNode } from 'react';
import Card, { CardTone } from './Card';

export interface StatTileProps {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  tone?: CardTone;
  hint?: string;
  compact?: boolean;
}

/** Numero grande com legenda: usado nas estatisticas e nos resumos de partida. */
export default function StatTile({ label, value, icon, tone = 'white', hint, compact = false }: StatTileProps) {
  return (
    <Card tone={tone} className={`${compact ? '!p-1.5' : '!p-3'} text-center shadow-pop-sm`}>
      {icon !== undefined && icon !== null && (
        <div aria-hidden="true" className={`${compact ? 'text-base' : 'text-2xl'} leading-none mb-0.5`}>
          {icon}
        </div>
      )}
      <div className={`font-display font-bold leading-tight tabular-nums ${compact ? 'text-lg' : 'text-2xl'}`}>{value}</div>
      <div className="text-xs font-bold uppercase tracking-wide opacity-70">{label}</div>
      {hint && <div className="text-[0.7rem] opacity-60 mt-0.5">{hint}</div>}
    </Card>
  );
}
