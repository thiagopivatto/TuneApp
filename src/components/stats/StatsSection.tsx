import type { ReactNode } from 'react';
import { Card } from '../ui';

interface Props {
  id: string;
  title: string;
  children: ReactNode;
}

/** Cartao de uma secao das estatisticas, com titulo. */
export default function StatsSection({ id, title, children }: Props) {
  return (
    <Card tone="paper" className="flex flex-col gap-3" aria-labelledby={id} role="region">
      <h2 id={id} className="font-display text-lg font-bold leading-tight">
        {title}
      </h2>
      {children}
    </Card>
  );
}
