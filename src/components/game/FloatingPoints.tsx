import { motion, useReducedMotion } from 'framer-motion';

interface Props {
  resultId: number;
  points: number;
  multiplier: number;
  /** Classe de posicionamento extra (para multijogador). */
  className?: string;
}

/** Chip flutuante "+850" que sobe e some quando o jogador acerta. */
export default function FloatingPoints({ resultId, points, multiplier, className = '' }: Props) {
  const reduceMotion = useReducedMotion();
  if (points <= 0) return null;

  return (
    <motion.div
      key={resultId}
      aria-hidden="true"
      initial={{ opacity: 0, y: reduceMotion ? 0 : 20, scale: 0.6 }}
      animate={
        reduceMotion
          ? { opacity: [0, 1, 1, 0] }
          : { opacity: [0, 1, 1, 0], y: [20, -10, -50, -90], scale: [0.6, 1.25, 1.1, 1] }
      }
      transition={{ duration: 1.5, ease: 'easeOut' }}
      className={`pointer-events-none absolute left-1/2 -translate-x-1/2 top-1/3 z-30 flex items-center gap-2 ${className}`}
    >
      <span className="px-4 py-1 rounded-full border-[3px] border-ink bg-candy-green text-ink shadow-pop-sm font-display text-3xl font-bold tabular-nums">
        +{points}
      </span>
      {multiplier > 1 && (
        <span className="px-2.5 py-0.5 rounded-full border-[3px] border-ink bg-candy-yellow text-ink font-display text-sm font-bold">
          x{multiplier}
        </span>
      )}
    </motion.div>
  );
}
