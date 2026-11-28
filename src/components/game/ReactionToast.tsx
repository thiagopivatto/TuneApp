import { motion, useReducedMotion } from 'framer-motion';

interface Props {
  /** Texto da reacao (ex.: "Nice one!"). Vazio = nada a mostrar. */
  text: string;
  correct: boolean;
  /** Muda a cada resultado para reiniciar a animacao. */
  resultId: number;
  className?: string;
}

/** Etiqueta de reacao sobre a capa durante a revelacao (verde ao acertar, vermelha ao errar). */
export default function ReactionToast({ text, correct, resultId, className = '' }: Props) {
  const reduceMotion = useReducedMotion();
  if (!text) return null;

  return (
    <motion.div
      key={resultId}
      aria-hidden="true"
      initial={reduceMotion ? false : { opacity: 0, y: -12, scale: 0.8 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 300, damping: 18 }}
      className={`pointer-events-none absolute left-1/2 top-2 z-20 -translate-x-1/2 max-w-[90%] ${className}`}
    >
      <span
        className={`block truncate px-4 py-1 rounded-full border-[3px] border-ink shadow-pop-sm font-display text-base font-bold ${
          correct ? 'bg-candy-green text-ink' : 'bg-candy-red text-white'
        }`}
      >
        {text}
      </span>
    </motion.div>
  );
}
