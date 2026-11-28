import { ReactNode } from 'react';
import Card, { CardTone } from './Card';

export interface StatTileProps {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  tone?: CardTone;
  hint?: string;
}

/** Numero grande com legenda: usado nas estatisticas e nos resumos de partida. */
export default function StatTile({ label, value, icon, tone = 'white', hint }: StatTileProps) {
  return (
    <Card tone={tone} className="!p-3 text-center shadow-pop-sm">
      {icon !== undefined && icon !== null && (
        <div aria-hidden="true" className="text-2xl leading-none mb-1">
          {icon}
        </div>
      )}
      <div className="font-display text-2xl font-bold leading-tight tabular-nums">{value}</div>
      <div className="text-xs font-bold uppercase tracking-wide opacity-70">{label}</div>
      {hint && <div className="text-[0.7rem] opacity-60 mt-0.5">{hint}</div>}
    </Card>
  );
}
