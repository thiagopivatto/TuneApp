import { HTMLAttributes } from 'react';

/** Pilula branca do cabecalho do jogo (rodada, pontos, codigo da sala...). */
export default function HudPill({ className = '', children, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={`inline-flex items-center gap-1 h-8 px-3 rounded-full border-[3px] border-ink bg-white text-ink font-display text-sm font-semibold whitespace-nowrap ${className}`}
      {...rest}
    >
      {children}
    </span>
  );
}
