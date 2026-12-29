import { HTMLAttributes } from 'react';

export type CardTone = 'paper' | 'white' | 'grape' | 'yellow' | 'green' | 'pink' | 'blue';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  tone?: CardTone;
  /** Remove o padding interno (util para listas/imagens que vao ate a borda). */
  flush?: boolean;
}

const TONES: Record<CardTone, string> = {
  paper: 'bg-paper text-ink',
  white: 'bg-white text-ink',
  grape: 'bg-grape-800 text-white',
  yellow: 'bg-candy-yellow text-ink',
  green: 'bg-candy-green text-ink',
  pink: 'bg-candy-pink text-white',
  blue: 'bg-candy-blue text-ink',
};

/** Cartao com contorno escuro e sombra dura (base visual de todos os paineis). */
export default function Card({ tone = 'paper', flush = false, className = '', children, ...rest }: CardProps) {
  const classes = [
    'bento-card rounded-3xl border-[3px] border-ink shadow-pop',
    TONES[tone],
    flush ? '' : 'p-4',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes} {...rest}>
      {children}
    </div>
  );
}
