import { ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import AudioVisualizer from './AudioVisualizer';

interface Props {
  src: string;
  /** Desfoque em px (diminui com o tempo; 0 na revelacao). */
  blurPx: number;
  /** Muda a cada rodada para reiniciar a animacao de entrada. */
  roundKey: string;
  visualizerActive: boolean;
  /** Esconde a capa e mostra um disco genérico (ajuste "Capa: esconder"). */
  hidden?: boolean;
  /** Efeitos extras sobre a capa (ex.: chamas do combo). */
  children?: ReactNode;
}

/**
 * Capa do album grande e quadrada: ocupa o espaco restante (limitada pela altura E pela largura
 * disponiveis), com o visualizador de audio na base. Nunca causa rolagem.
 */
export default function CoverArt({ src, blurPx, roundKey, visualizerActive, hidden = false, children }: Props) {
  const reduceMotion = useReducedMotion();

  return (
    <div className="absolute inset-0 flex items-center justify-center [container-type:size]">
      <div
        className="aspect-square w-[min(100cqw,100cqh)]"
        style={{ transform: 'scale(calc(1 + var(--bass, 0) * 0.05))', transition: 'transform 80ms linear' }}
      >
        <motion.div
          key={roundKey}
          initial={reduceMotion ? false : { scale: 0.85, opacity: 0, rotate: -4 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 220, damping: 18 }}
          className="relative w-full h-full overflow-hidden rounded-3xl border-4 border-ink bg-grape-800 shadow-pop"
        >
          {hidden ? (
            <div
              data-testid="cover-hidden"
              aria-hidden="true"
              className="flex h-full w-full items-center justify-center bg-gradient-to-br from-grape-700 to-grape-900 text-[min(40cqw,40cqh)] leading-none"
            >
              💿
            </div>
          ) : (
            <img
              src={src}
              alt=""
              aria-hidden="true"
              className="w-full h-full object-cover scale-110 transition-[filter] duration-700"
              style={{ filter: `blur(${Math.max(blurPx, 0)}px)` }}
            />
          )}
          <div className="absolute inset-x-0 bottom-0 h-1/4 px-2 pb-1 bg-gradient-to-t from-ink/70 to-transparent">
            <AudioVisualizer active={visualizerActive} />
          </div>
          {children}
        </motion.div>
      </div>
    </div>
  );
}
