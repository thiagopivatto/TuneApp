import { MouseEvent, useCallback, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

export interface OptionPick {
  playerId: number;
  answer: string | null;
}

interface Props {
  options: string[];
  eliminated: string[];
  disabled: boolean;
  revealed: boolean;
  correctAnswer: string;
  picks: OptionPick[];
  /** Rotulos de tecla por opcao (ex.: ["1"] ou ["A", "J"]). */
  keyLabels: string[][];
  /** Nomes curtos dos jogadores, usados quando ha mais de um. */
  playerTags: string[];
  onSelect: (option: string) => void;
}

const PLAYER_TAG_COLORS = ['bg-[#4ff4f9] text-[#0f1729]', 'bg-[#ff6fb5] text-[#0f1729]'];
const SPARKS = Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2);

interface Ripple {
  id: number;
  x: number;
  y: number;
  index: number;
}

export default function AnswerOptions({
  options,
  eliminated,
  disabled,
  revealed,
  correctAnswer,
  picks,
  keyLabels,
  playerTags,
  onSelect,
}: Props) {
  const reduceMotion = useReducedMotion();
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const rippleId = useRef(0);

  const addRipple = useCallback(
    (event: MouseEvent<HTMLButtonElement>, index: number) => {
      if (reduceMotion) return;
      const rect = event.currentTarget.getBoundingClientRect();
      const id = ++rippleId.current;
      setRipples((current) => [
        ...current,
        { id, index, x: event.clientX - rect.left || rect.width / 2, y: event.clientY - rect.top || rect.height / 2 },
      ]);
      setTimeout(() => setRipples((current) => current.filter((r) => r.id !== id)), 650);
    },
    [reduceMotion]
  );

  return (
    <div className="grid grid-cols-2 gap-[clamp(0.3rem,1vh,0.6rem)]" role="group">
      {options.map((option, index) => {
        const isEliminated = eliminated.includes(option);
        const isCorrect = revealed && option === correctAnswer;
        const optionPicks = picks.filter((p) => p.answer === option);
        const wrongPick = revealed && !isCorrect && optionPicks.length > 0;
        const isDisabled = disabled || revealed || isEliminated;

        let style = 'bg-[#ffffff08] border-[#ffffff15] hover:bg-[#ffffff14] hover:border-[#4ff4f960]';
        if (isCorrect) style = 'bg-[#2fd27a33] border-[#6dff9c] shadow-[0_0_18px_rgba(109,255,156,0.35)]';
        else if (wrongPick) style = 'bg-[#ff3d7133] border-[#ff6b6b]';
        else if (revealed) style = 'bg-[#ffffff05] border-[#ffffff10] opacity-60';
        else if (isEliminated) style = 'bg-[#ffffff04] border-[#ffffff08] opacity-30 line-through';
        else if (optionPicks.length > 0) style = 'bg-[#4ff4f920] border-[#4ff4f9]';

        return (
          <motion.button
            key={`${option}-${index}`}
            type="button"
            disabled={isDisabled}
            onClick={(event) => {
              addRipple(event, index);
              onSelect(option);
            }}
            initial={reduceMotion ? false : { opacity: 0, y: 14 }}
            animate={{
              opacity: isEliminated ? 0.3 : 1,
              y: 0,
              x: wrongPick && !reduceMotion ? [0, -8, 8, -6, 6, -3, 0] : 0,
              scale: isCorrect && !reduceMotion ? [1, 1.06, 1] : 1,
            }}
            transition={{ delay: reduceMotion || revealed ? 0 : index * 0.05, duration: revealed ? 0.5 : 0.25 }}
            whileHover={isDisabled || reduceMotion ? undefined : { scale: 1.025, rotateX: 4, z: 0 }}
            whileTap={isDisabled || reduceMotion ? undefined : { scale: 0.96 }}
            style={{ transformPerspective: 600 }}
            className={`relative overflow-hidden flex items-center gap-2 text-left px-3 min-h-[clamp(2.7rem,7vh,3.6rem)] rounded-xl border-2 transition-colors duration-200 disabled:cursor-not-allowed ${style}`}
          >
            <span className="flex gap-1 flex-shrink-0">
              {(keyLabels[index] ?? []).map((label) => (
                <kbd
                  key={label}
                  className="min-w-[1.5rem] h-6 px-1 flex items-center justify-center rounded-md bg-[#ffffff18] text-[0.7rem] font-bold text-[#4ff4f9]"
                >
                  {label}
                </kbd>
              ))}
            </span>
            <span className="flex-1 min-w-0 font-medium text-white text-sm leading-tight line-clamp-2 break-words">
              {option}
            </span>
            {optionPicks.length > 0 && playerTags.length > 1 && (
              <span className="flex gap-1 flex-shrink-0">
                {optionPicks.map((pick) => (
                  <span
                    key={pick.playerId}
                    className={`px-1.5 py-0.5 rounded-full text-[0.65rem] font-bold ${PLAYER_TAG_COLORS[pick.playerId % 2]}`}
                  >
                    {playerTags[pick.playerId]}
                  </span>
                ))}
              </span>
            )}
            {isCorrect && <span aria-hidden="true">✓</span>}
            {wrongPick && <span aria-hidden="true">✗</span>}

            {ripples
              .filter((r) => r.index === index)
              .map((r) => (
                <span key={r.id} className="ripple-dot" style={{ left: r.x, top: r.y }} />
              ))}

            {isCorrect && !reduceMotion &&
              SPARKS.map((angle, i) => (
                <motion.span
                  key={i}
                  aria-hidden="true"
                  initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                  animate={{ x: Math.cos(angle) * 46, y: Math.sin(angle) * 22, opacity: 0, scale: 0.2 }}
                  transition={{ duration: 0.8, ease: 'easeOut' }}
                  className="absolute right-6 top-1/2 w-1.5 h-1.5 rounded-full bg-[#ffd166] pointer-events-none"
                />
              ))}
          </motion.button>
        );
      })}
    </div>
  );
}
