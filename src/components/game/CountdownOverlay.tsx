import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

interface Props {
  /** Nome do modo/lista. */
  title: string;
  /** Descricao curta abaixo do titulo. */
  subtitle: string;
  /** 3, 2, 1... e 0 mostra `goLabel`. */
  count: number;
  goLabel: string;
  /** Dica de teclas/jogo abaixo do numero. */
  hint?: string;
}

/** Tela cheia da contagem 3-2-1 antes de comecar a primeira musica. */
export default function CountdownOverlay({ title, subtitle, count, goLabel, hint }: Props) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-grape-800 px-6 text-center"
    >
      <div aria-hidden="true" className="text-6xl leading-none mb-2">
        🎵
      </div>
      <div className="font-display text-4xl sm:text-5xl font-bold text-white text-outline">{title}</div>
      <p className="max-w-md mt-1 mb-4 text-lg font-semibold text-white">{subtitle}</p>
      <div className="relative w-[18rem] h-[14rem] flex items-center justify-center">
        {!reduceMotion && (
          <motion.span
            key={`ring-${count}`}
            data-testid="countdown-ring"
            aria-hidden="true"
            initial={{ scale: 0.4, opacity: 1 }}
            animate={{ scale: 3.4, opacity: 0 }}
            transition={{ duration: 0.85 }}
            className="absolute w-36 h-36 rounded-full border-[6px] border-candy-yellow pointer-events-none"
          />
        )}
        <AnimatePresence mode="wait">
          <motion.div
            key={count}
            initial={reduceMotion ? false : { scale: 2.6, opacity: 0, rotate: -8 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            exit={reduceMotion ? undefined : { scale: 0.4, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 18 }}
            className="font-display text-[clamp(7rem,28vw,13rem)] font-bold leading-none text-candy-yellow text-outline"
          >
            {count > 0 ? count : goLabel}
          </motion.div>
        </AnimatePresence>
      </div>
      {hint && <p className="mt-6 text-sm font-semibold text-white/80">{hint}</p>}
    </motion.div>
  );
}
