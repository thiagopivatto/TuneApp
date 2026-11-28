import { HTMLAttributes } from 'react';

export type ChipTone = 'white' | 'yellow' | 'green' | 'pink' | 'blue' | 'orange' | 'grape';

export interface ChipProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: ChipTone;
}

const TONES: Record<ChipTone, string> = {
  white: 'bg-white text-ink',
  yellow: 'bg-candy-yellow text-ink',
  green: 'bg-candy-green text-ink',
  pink: 'bg-candy-pink text-white',
  blue: 'bg-candy-blue text-ink',
  orange: 'bg-candy-orange text-ink',
  grape: 'bg-grape-200 text-ink',
};

/** Etiqueta pequena e arredondada (nivel, modo, resultado...). */
export default function Chip({ tone = 'white', className = '', children, ...rest }: ChipProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border-2 border-ink text-xs font-bold leading-tight ${TONES[tone]} ${className}`}
      {...rest}
    >
      {children}
    </span>
  );
}
