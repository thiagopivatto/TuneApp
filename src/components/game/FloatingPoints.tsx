import { motion, useReducedMotion } from 'framer-motion';

interface Props {
  resultId: number;
  points: number;
  multiplier: number;
  /** Classe de posicionamento extra (para multijogador). */
  className?: string;
}

/** Pontos que sobem e desaparecem quando o jogador acerta. */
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
      className={`pointer-events-none absolute left-1/2 -translate-x-1/2 top-1/3 z-30 text-center ${className}`}
    >
      <div className="text-5xl font-extrabold text-[#6dff9c] drop-shadow-[0_0_14px_rgba(109,255,156,0.8)]">
        +{points}
      </div>
      {multiplier > 1 && (
        <div className="mt-1 inline-block px-3 py-0.5 rounded-full bg-[#ffd166] text-[#0f1729] text-sm font-bold">
          x{multiplier}
        </div>
      )}
    </motion.div>
  );
}
